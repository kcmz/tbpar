import { useCallback, useEffect, useState } from 'react'
import {
  enableNotifications,
  disableNotifications,
  notificationPermission,
  showTestNotification,
  resetPushSubscription,
  pushSupportProbe,
  type EnableResult,
} from '../lib/notifications'
import { useAuth } from '../contexts/AuthContext'

// Aynı sekme oturumunda OTOMATİK doğrulama yalnızca BİR kez yapılır.
// Header zili ve Profil sayfası aynı hook'u bağlar; her sayfa yüklemesinde getToken
// çağrılırsa tarayıcı push servisi "too many registrations" hatası verir.
let sessionChecked = false
let sessionResult: EnableResult | null = null

/**
 * Bildirim aç/kapa durumunu yönetir.
 * Teşhis alanları:
 *  - permission : tarayıcının gerçek izin durumu (default / granted / denied)
 *  - detail     : token alınamadıysa tarayıcı/Firebase hata kodu
 *  - pushCode   : 'push-service' ise sorun tarayıcı/ağ tarafında (izinde değil)
 *  - probe()    : siteden bağımsız push servisi testi
 *  - reset()    : bozuk aboneliği silip (unsubscribe+deleteToken) yeniden dener
 */
export function useNotificationToggle() {
  const { profile } = useAuth()
  const [on, setOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const [detail, setDetail] = useState<string | null>(null)
  const [pushCode, setPushCode] = useState<EnableResult['code'] | null>(null)
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    notificationPermission(),
  )
  const [testResult, setTestResult] = useState<'ok' | 'fail' | null>(null)
  const [probeResult, setProbeResult] = useState<{ ok: boolean; detail: string } | null>(null)
  const [resetDone, setResetDone] = useState(false)

  const [dismissed, setDismissed] = useState(false)

  /** Bir sonucu state'e uygular (başarısızlık arayüzde gösterilmez, konsola yazılır) */
  const applyResult = useCallback((r: EnableResult) => {
    setOn(r.status === 'granted')
    if (r.status === 'granted') {
      setError(false)
      setDetail(null)
      setPushCode(null)
      return
    }
    // Sessiz mod: kullanıcıya hata balonu gösterilmez; teşhis için konsola yazılır
    console.warn('[notif] enable failed:', r.code ?? 'unknown', r.detail ?? '')
    setError(true)
    setDetail(r.detail ?? null)
    setPushCode(r.code ?? null)
  }, [])

  useEffect(() => {
    if (!profile) return
    setPermission(notificationPermission())
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      setOn(false)
      return
    }
    // Bu oturumda zaten denendiyse sonucu tekrar kullan (tekrar kayıt yapma)
    if (sessionChecked && sessionResult) {
      applyResult(sessionResult)
      return
    }
    sessionChecked = true
    let cancelled = false
    enableNotifications(profile.uid).then((r) => {
      sessionResult = r
      if (!cancelled) applyResult(r)
    })
    return () => {
      cancelled = true
    }
  }, [profile?.uid, profile, applyResult])

  // Kullanıcı tarayıcı ayarlarından izni değiştirip sekmeye dönerse durumu tazele
  useEffect(() => {
    function onFocus() {
      setPermission(notificationPermission())
    }
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [])

  const toggle = useCallback(async () => {
    if (!profile || busy) return
    setBusy(true)
    setError(false)
    setDetail(null)
    setPushCode(null)
    setTestResult(null)
    setResetDone(false)
    setDismissed(false)
    try {
      if (on) {
        await disableNotifications(profile.uid)
        setOn(false)
      } else {
        // Kullanıcı açıkça istedi → cooldown'ı yok say
        const r = await enableNotifications(profile.uid, { force: true })
        sessionChecked = true
        sessionResult = r
        setPermission(notificationPermission())
        applyResult(r)
      }
    } finally {
      setBusy(false)
    }
  }, [profile, busy, on, applyResult])

  /** Bozuk push aboneliğini sıfırlayıp yeniden dener */
  const reset = useCallback(async () => {
    if (!profile || busy) return
    setBusy(true)
    setError(false)
    setDetail(null)
    setPushCode(null)
    setTestResult(null)
    setDismissed(false)
    try {
      await resetPushSubscription(profile.uid)
      const r = await enableNotifications(profile.uid, { force: true })
      sessionChecked = true
      sessionResult = r
      setPermission(notificationPermission())
      applyResult(r)
      setResetDone(r.status === 'granted')
    } finally {
      setBusy(false)
    }
  }, [profile, busy, applyResult])

  /** Yerel test bildirimi — masaüstü kurulumunu doğrulamak için */
  const test = useCallback(async (title: string, body: string) => {
    setTestResult(null)
    const ok = await showTestNotification(title, body)
    setTestResult(ok ? 'ok' : 'fail')
    return ok
  }, [])

  /** Tarayıcı push servisine ulaşabiliyor mu (siteden bağımsız test) */
  const probe = useCallback(async () => {
    setProbeResult(null)
    const r = await pushSupportProbe()
    setProbeResult(r)
    return r
  }, [])

  return {
    on,
    busy,
    error,
    detail,
    pushCode,
    permission,
    testResult,
    probeResult,
    resetDone,
    dismissed,
    dismiss: () => setDismissed(true),
    toggle,
    test,
    probe,
    reset,
    supported: typeof window !== 'undefined' && 'Notification' in window,
  }
}


