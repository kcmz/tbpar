import { messaging } from '../lib/firebase'
import { deleteToken, getToken, onMessage } from 'firebase/messaging'
import { doc, setDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { BRAND } from '../brand'

// Bildirim ikonu (varsayılan: klan logosu). BrandContext canlı olarak güncelleyebilir.
let notifIcon: string = BRAND.assets.logo

/** Bildirim ikonunu canlı güncelle (BrandContext, Firestore'dan logo değişince çağırır) */
export function setNotifIcon(url: string) {
  if (url) notifIcon = url
}
// Bu cihazın token'ı — yalnızca KENDİ cihazının kaydını silmek için saklanır
const DEVICE_TOKEN_KEY = 'par-fcm-token'
// FCM service worker'ı
const SW_URL = '/firebase-messaging-sw.js'
// Teşhis/önbellek anahtarları: gereksiz tekrar kayıtları önler
const LAST_FAIL_KEY = 'par-fcm-last-fail'
const VERIFIED_KEY = 'par-fcm-verified-at'
// Bu süre içinde OTOMATİK tekrar kayıt denenmez
// (Chrome/Edge push servisi "too many registrations" durumunda hata verir)
const RETRY_COOLDOWN_MS = 30 * 60 * 1000
// Token bu süre içinde doğrulandıysa getToken tekrar çağrılmaz
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000

/** Bildirim açma denemesinin sonucu; detail: tanı kodu (UI'da gösterilir) */
export type EnableResult = {
  status: 'granted' | 'denied' | 'error'
  detail?: string
  /** 'push-service' → tarayıcının push servisi kaydı reddetti (ağ/profil/politika sorunu) */
  code?: 'push-service' | 'other'
}

export function notificationsSupported(): boolean {
  return 'Notification' in window && 'serviceWorker' in navigator
}

/** Tarayıcının mevcut bildirim izni */
export function notificationPermission(): NotificationPermission | 'unsupported' {
  if (!('Notification' in window)) return 'unsupported'
  return Notification.permission
}

/** Hatayı kısa bir tanı metnine çevirir (Firebase hata kodu + mesaj) */
function describeError(e: unknown): string {
  const err = e as { code?: string; message?: string; name?: string }
  const code = err?.code ? String(err.code).replace(/^messaging\//, '') : ''
  const msg = err?.message ? String(err.message) : err?.name ? String(err.name) : String(e)
  return [code, msg].filter(Boolean).join(': ').slice(0, 180)
}

/**
 * Tarayıcının push servisi hatası mı?
 * Chrome/Edge: "Registration failed - push service error" (AbortError, DOMException 20)
 * Bu bir izin sorunu DEĞİL: tarayıcı FCM push servisine abone olamıyor demektir
 * (ağ/VPN engeli, yönetilen cihaz politikası, bozuk profil veya çok fazla kayıt).
 */
export function isPushServiceError(e: unknown): boolean {
  const err = e as { name?: string; message?: string; code?: number }
  return /push service/i.test(String(err?.message ?? ''))
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* localStorage yoksa sorun değil */
  }
}

function removeKey(key: string) {
  try {
    localStorage.removeItem(key)
  } catch {
    /* yoksay */
  }
}

/** Son başarısız denemeyi kaydet — otomatik tekrar denemeleri frenler */
function setLastFail(detail: string) {
  writeJson(LAST_FAIL_KEY, { at: Date.now(), detail })
}

/** Cooldown içindeki son hatayı döner (yoksa null) */
export function getRecentFail(): { at: number; detail: string } | null {
  const f = readJson<{ at: number; detail: string }>(LAST_FAIL_KEY)
  if (!f || Date.now() - f.at > RETRY_COOLDOWN_MS) return null
  return f
}

export function clearFailCache() {
  removeKey(LAST_FAIL_KEY)
}

function markVerified() {
  writeJson(VERIFIED_KEY, { at: Date.now() })
}

function isRecentlyVerified(): boolean {
  const v = readJson<{ at: number }>(VERIFIED_KEY)
  return !!v && Date.now() - v.at < VERIFY_TTL_MS
}

function clearVerified() {
  removeKey(VERIFIED_KEY)
}

/** Sadece FCM service worker'ının kaydını bulur (bayat /sw.js kayıtlarını yok sayar) */
async function findMessagingRegistration(): Promise<ServiceWorkerRegistration | undefined> {
  try {
    const regs = await navigator.serviceWorker.getRegistrations()
    return regs.find((r) => {
      const sw = r.active ?? r.waiting ?? r.installing
      return !!sw && sw.scriptURL.includes('firebase-messaging-sw.js')
    })
  } catch {
    return undefined
  }
}

/** Kaydın aktif hâle gelmesini bekler (en fazla 10 sn) */
async function waitForActivation(reg: ServiceWorkerRegistration): Promise<void> {
  const sw = reg.installing ?? reg.waiting ?? reg.active
  if (!sw || sw.state === 'activated') return
  await new Promise<void>((resolve) => {
    const finish = () => {
      if (sw.state === 'activated' || sw.state === 'redundant') {
        sw.removeEventListener('statechange', finish)
        clearTimeout(timer)
        resolve()
      }
    }
    const timer = setTimeout(resolve, 10000)
    sw.addEventListener('statechange', finish)
    finish()
  })
}

/**
 * FCM için HAZIR (aktif) service worker kaydı döner.
 * - Önce mevcut firebase-messaging-sw.js kaydı aranır (başka/bayat kayıt varsa yok sayılır)
 * - Yoksa kaydedilir, yeni sürüm denetlenir ve aktif olması beklenir.
 * Bu adım atlanırsa masaüstü tarayıcılarda "no active Service Worker" hatası oluşur.
 */
export async function getReadyRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null

  let reg = await findMessagingRegistration()
  if (!reg) {
    try {
      reg = await navigator.serviceWorker.register(SW_URL, { scope: '/', updateViaCache: 'none' })
    } catch {
      // kayıt başarısız — mevcut kayıt varsa onu kullan
      reg = await findMessagingRegistration()
    }
  }
  if (!reg) return null

  await waitForActivation(reg)
  // Yeni sürüm varsa denetle (eski SW takılı kalmasın)
  await reg.update().catch(() => {})
  return reg
}

function getDeviceToken(): string | null {
  try {
    return localStorage.getItem(DEVICE_TOKEN_KEY)
  } catch {
    return null
  }
}

function setDeviceToken(token: string | null) {
  try {
    if (token) localStorage.setItem(DEVICE_TOKEN_KEY, token)
    else localStorage.removeItem(DEVICE_TOKEN_KEY)
  } catch {
    /* localStorage yoksa sorun değil */
  }
}

async function deleteTokenDoc(uid: string, token: string) {
  await deleteDoc(doc(db, 'users', uid, 'tokens', token)).catch(() => {})
}

/**
 * Kullanıcının bildirim iznini ister, cihaz token'ını alır ve Firestore'a kaydeder.
 * Hata durumunda `detail` alanında tanı kodu döner (ör. "token-subscribe-failed: ..."),
 * böylece masaüstü tarayıcı sorunları ekranda görülebilir.
 */
export async function enableNotifications(uid: string, opts?: { force?: boolean }): Promise<EnableResult> {
  if (!('Notification' in window)) return { status: 'error', detail: 'no-notification-api' }
  if (!('serviceWorker' in navigator)) return { status: 'error', detail: 'no-service-worker' }

  // İzin isteği kullanıcı tıklamasıyla AYNI görevde başlamalı (masaüstü Chrome/Edge şartı)
  let permission: NotificationPermission = Notification.permission
  if (permission === 'default') {
    try {
      permission = await Notification.requestPermission()
    } catch (e) {
      return { status: 'error', detail: describeError(e) }
    }
  }
  if (permission !== 'granted') return { status: 'denied', detail: permission }

  // 1) ÇOK FAZLA KAYIT OLUŞMASIN: 30 dk içinde push servisi hatası aldıysak otomatik deneme yapma.
  //    (Chrome/Edge aynı origin'den sürekli abone olunca "push service error" verir)
  if (!opts?.force) {
    const recent = getRecentFail()
    if (recent) return { status: 'error', code: 'push-service', detail: `push-service-error (${recent.detail})` }
  }

  try {
    const msg = await messaging
    if (!msg) return { status: 'granted', detail: 'no-fcm-support' } // izin var, FCM yok (ör. iOS)

    const reg = await getReadyRegistration()
    if (!reg) return { status: 'error', detail: 'no-active-service-worker' }

    // 2) HIZLI YOL: abonelik zaten varsa ve token 24 saat içinde doğrulandıysa
    //    getToken'ı hiç çağırma — push servisine gereksiz kayıt yapılmaz.
    const cached = getDeviceToken()
    if (!opts?.force && cached && isRecentlyVerified()) {
      const sub = await reg.pushManager.getSubscription().catch(() => null)
      if (sub) {
        await setDoc(doc(db, 'users', uid, 'tokens', cached), {
          token: cached,
          platform: navigator.userAgent.slice(0, 120),
          createdAt: Date.now(),
        })
        return { status: 'granted', detail: 'cached' }
      }
    }

    // VAPID anahtarı .env'den okunur
    const vapidKey = import.meta.env.VITE_FB_VAPID_KEY
    if (!vapidKey) return { status: 'error', detail: 'missing-vapid-key' }

    let token = ''
    try {
      token = await getToken(msg, { vapidKey, serviceWorkerRegistration: reg })
    } catch {
      // SW bayat olabilir: güncelleyip bir kez daha dene
      await reg.update().catch(() => {})
      await waitForActivation(reg)
      try {
        token = await getToken(msg, { vapidKey, serviceWorkerRegistration: reg })
      } catch (e2) {
        if (isPushServiceError(e2)) {
          setLastFail(describeError(e2))
          return { status: 'error', code: 'push-service', detail: describeError(e2) }
        }
        return { status: 'error', detail: describeError(e2) }
      }
    }
    if (!token) return { status: 'error', detail: 'empty-token' }

    // Eski cihaz token'ı değiştiyse eskisini temizle (bayat kayıt birikmesin)
    const old = getDeviceToken()
    if (old && old !== token) await deleteTokenDoc(uid, old)
    setDeviceToken(token)

    // Token'ı users/{uid}/tokens alt koleksiyonuna kaydet (cihaz başına bir doküman)
    await setDoc(doc(db, 'users', uid, 'tokens', token), {
      token,
      platform: navigator.userAgent.slice(0, 120),
      createdAt: Date.now(),
    })
    markVerified()
    clearFailCache()
    return { status: 'granted' }
  } catch (e) {
    console.error('enableNotifications', e)
    if (isPushServiceError(e)) {
      setLastFail(describeError(e))
      return { status: 'error', code: 'push-service', detail: describeError(e) }
    }
    return { status: 'error', detail: describeError(e) }
  }
}

// Bildirimleri kapat: yalnızca BU CİHAZIN token'ını siler — diğer cihazlar etkilenmez
export async function disableNotifications(uid: string): Promise<void> {
  try {
    const deviceToken = getDeviceToken()
    if (deviceToken) {
      await deleteTokenDoc(uid, deviceToken)
      setDeviceToken(null)
    }
    // FCM tarafında da token'ı geçersiz kıl (yalnızca izin hâlâ verilmişse)
    const msg = await messaging
    if (msg && 'Notification' in window && Notification.permission === 'granted') {
      await deleteToken(msg).catch(() => {})
    }
  } catch (e) {
    console.error('disableNotifications', e)
  }
}

/**
 * Bozuk/takılı push aboneliğini temizler.
 * "Registration failed - push service error" durumunda tarayıcıya kayıtlı abonelik
 * bozulmuş olabilir; unsubscribe + deleteToken ile sıfırlanır, sonra yeniden denenebilir.
 */
export async function resetPushSubscription(uid: string): Promise<void> {
  // 1) FCM token'ını geçersiz kıl
  try {
    const msg = await messaging
    if (msg) await deleteToken(msg).catch(() => {})
  } catch {
    /* yoksay */
  }
  // 2) Tarayıcıdaki push aboneliğini kaldır
  try {
    const reg = await getReadyRegistration()
    const sub = await reg?.pushManager.getSubscription()
    if (sub) await sub.unsubscribe().catch(() => {})
  } catch {
    /* yoksay */
  }
  // 3) Firestore'daki bu cihazın token dokümanını sil
  const deviceToken = getDeviceToken()
  if (deviceToken) await deleteTokenDoc(uid, deviceToken)
  setDeviceToken(null)
  // 4) Önbellekleri temizle → yeni deneme hemen yapılabilir
  clearFailCache()
  clearVerified()
}

/**
 * Siteden BAĞIMSIZ push testi: tarayıcı FCM push servisine abone olabiliyor mu?
 * - ok:true  → tarayıcı/ağ tarafı sağlam (sorun VAPID/Firebase tarafında olabilir)
 * - ok:false → tarayıcı/ağ push servisine ulaşamıyor (sorun sitede DEĞİL:
 *              ağ/VPN engeli, yönetilen cihaz politikası, bozuk profil veya Edge hatası)
 */
export async function pushSupportProbe(): Promise<{ ok: boolean; detail: string }> {
  if (!('serviceWorker' in navigator)) return { ok: false, detail: 'no-service-worker' }
  try {
    const reg = await getReadyRegistration()
    if (!reg?.active) return { ok: false, detail: 'no-active-service-worker' }
    const existing = await reg.pushManager.getSubscription()
    if (existing) return { ok: true, detail: 'existing-subscription' }
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true })
    await sub.unsubscribe().catch(() => {})
    return { ok: true, detail: 'subscribed-then-removed' }
  } catch (e) {
    return { ok: false, detail: describeError(e) }
  }
}

/**
 * Yerel test bildirimi (sunucu gerekmez).
 * Masaüstü Edge/Chrome kurulumunun doğru olduğunu kullanıcı böylece doğrulayabilir.
 */
export async function showTestNotification(title: string, body: string): Promise<boolean> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false
  try {
    const reg = await getReadyRegistration()
    if (reg?.active) {
      await reg.showNotification(title, { body, icon: notifIcon, badge: notifIcon, tag: 'par-test' })
      return true
    }
    new Notification(title, { body, icon: notifIcon })
    return true
  } catch (e) {
    console.error('showTestNotification', e)
    return false
  }
}

// Site açıkken yeni duyuru geldiğinde sekme içi sistem bildirimi göster
export async function watchForegroundMessages(): Promise<(() => void) | null> {
  const msg = await messaging
  if (!msg) return null
  const unsub = onMessage(msg, (payload) => {
    const title = (payload.data?.title as string) || 'PAR'
    const body = (payload.data?.body as string) || ''
    if (Notification.permission === 'granted') {
      new Notification(title, { body, icon: notifIcon })
    }
  })
  return unsub
}

