/**
 * PAR klan sitesi — Cloud Functions
 *
 * 1) onAnnouncementCreated: Yeni duyuru → FCM push (günlük 5 limit) + e-posta bildirimi
 * 2) onMessageCreated:      Sohbet mesajlarını 500'de tutar + bahsetme/yanıt e-postası
 *
 * E-posta gönderen: Gmail SMTP (tbparklan@gmail.com)
 *   - SMTP_PASSWORD Firebase Secret Manager'dan gelir
 *   - Secret tanımlı değilse gönderim yapılmaz ve hata durumu kaydedilir
 *
 * Deploy:  firebase deploy --only functions
 */
const { onDocumentCreated } = require('firebase-functions/v2/firestore')
const { onCall, HttpsError } = require('firebase-functions/v2/https')
const { onSchedule } = require('firebase-functions/v2/scheduler')
const { initializeApp } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const { getMessaging } = require('firebase-admin/messaging')
const { getStorage } = require('firebase-admin/storage')
const nodemailer = require('nodemailer')

initializeApp()

// ===========================================================================
// E-POSTA BİLDİRİMLERİ (duyuru / bahsetme / yanıt)
// ---------------------------------------------------------------------------
// Gönderen: Gmail SMTP (tbparklan@gmail.com)
// SMTP_PASSWORD Firebase Secret Manager'dan gelir. Secret yoksa gönderim yapılmaz.
// Kullanıcı tercihleri: users/{uid}.emailNotify = { enabled, announcements, mentions, replies, to }
// (Varsayılan KAPALI — kullanıcı profilinden açar)
// ===========================================================================

// Klan kimliği — src/brand.ts ile aynı değerleri taşır (bkz. functions/brand.js)
const BRAND = require('./brand')
const SITE_URL = BRAND.siteUrl
const ADMIN_EMAIL = BRAND.adminEmail
const MAIL_FROM = BRAND.mailFrom
const MAIL_REPLY_TO = BRAND.mailReplyTo
// Gmail SMTP: uygulama şifresi Firebase Secret Manager'dan gelir.
const SMTP_HOST = process.env.SMTP_HOST || 'smtp.gmail.com'
const SMTP_PORT = Number(process.env.SMTP_PORT || 465)
const SMTP_USER = process.env.SMTP_USER || 'tbparklan@gmail.com'
const SMTP_PASSWORD = process.env.SMTP_PASSWORD || ''
const MAX_EMAIL_RECIPIENTS = 200
const smtpTransport = SMTP_PASSWORD
  ? nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: process.env.SMTP_SECURE !== 'false' && SMTP_PORT === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    })
  : null
const MAIL_MODE = smtpTransport ? 'smtp' : 'smtp-missing'

// E-posta metinleri (kullanıcının diline göre) — tr varsayılan
const MAIL_LANGS = {
  tr: {
    hello: (n) => `Merhaba ${n},`,
    annSubject: (t) => `${BRAND.name} — Yeni duyuru: ${t}`,
    annHeading: '📢 Yeni Duyuru',
    mentionSubject: (a) => `${BRAND.name} — ${a} senden bahsetti`,
    mentionHeading: (a) => `💬 ${a} senden bahsetti`,
    replySubject: (a) => `${BRAND.name} — ${a} mesajını yanıtladı`,
    replyHeading: (a) => `↩️ ${a} mesajını yanıtladı`,
    openSite: 'Sitede Aç',
    noReplyTitle: 'Bu e-posta YANITLANAMAZ',
    noReply: 'Bu adres otomatik gönderim içindir; gelen yanıtlar okunmaz. Lütfen bu e-postayı yanıtlamayın.',
    hint: 'E-posta bildirimlerini kapatmak için: Profil → 📧 E-posta Bildirimleri.',
  },
  en: {
    hello: (n) => `Hello ${n},`,
    annSubject: (t) => `${BRAND.name} — New announcement: ${t}`,
    annHeading: '📢 New Announcement',
    mentionSubject: (a) => `${BRAND.name} — ${a} mentioned you`,
    mentionHeading: (a) => `💬 ${a} mentioned you`,
    replySubject: (a) => `${BRAND.name} — ${a} replied to your message`,
    replyHeading: (a) => `↩️ ${a} replied to your message`,
    openSite: 'Open the site',
    noReplyTitle: 'This e-mail CANNOT be replied to',
    noReply: 'This address is for automated delivery only; replies are not read. Please do not reply to this e-mail.',
    hint: 'To turn off e-mail notifications: Profile → 📧 E-mail Notifications.',
  },
  de: {
    hello: (n) => `Hallo ${n},`,
    annSubject: (t) => `${BRAND.name} — Neue Ankündigung: ${t}`,
    annHeading: '📢 Neue Ankündigung',
    mentionSubject: (a) => `${BRAND.name} — ${a} hat dich erwähnt`,
    mentionHeading: (a) => `💬 ${a} hat dich erwähnt`,
    replySubject: (a) => `${BRAND.name} — ${a} hat auf deine Nachricht geantwortet`,
    replyHeading: (a) => `↩️ ${a} hat auf deine Nachricht geantwortet`,
    openSite: 'Website öffnen',
    noReplyTitle: 'Diese E-Mail kann NICHT beantwortet werden',
    noReply: 'Diese Adresse dient nur dem automatischen Versand; Antworten werden nicht gelesen. Bitte antworte nicht.',
    hint: 'E-Mail-Benachrichtigungen deaktivieren: Profil → 📧 E-Mail-Benachrichtigungen.',
  },
  es: {
    hello: (n) => `Hola ${n},`,
    annSubject: (t) => `${BRAND.name} — Nuevo aviso: ${t}`,
    annHeading: '📢 Nuevo Aviso',
    mentionSubject: (a) => `${BRAND.name} — ${a} te ha mencionado`,
    mentionHeading: (a) => `💬 ${a} te ha mencionado`,
    replySubject: (a) => `${BRAND.name} — ${a} respondió a tu mensaje`,
    replyHeading: (a) => `↩️ ${a} respondió a tu mensaje`,
    openSite: 'Abrir el sitio',
    noReplyTitle: 'Este correo NO admite respuesta',
    noReply: 'Esta dirección es solo para envíos automáticos; las respuestas no se leen. No respondas a este correo.',
    hint: 'Para desactivar los correos: Perfil → 📧 Notificaciones por correo.',
  },
  pt: {
    hello: (n) => `Olá ${n},`,
    annSubject: (t) => `${BRAND.name} — Novo aviso: ${t}`,
    annHeading: '📢 Novo Aviso',
    mentionSubject: (a) => `${BRAND.name} — ${a} mencionou-te`,
    mentionHeading: (a) => `💬 ${a} mencionou-te`,
    replySubject: (a) => `${BRAND.name} — ${a} respondeu à tua mensagem`,
    replyHeading: (a) => `↩️ ${a} respondeu à tua mensagem`,
    openSite: 'Abrir o site',
    noReplyTitle: 'Este e-mail NÃO pode ser respondido',
    noReply: 'Este endereço é apenas para envio automático; as respostas não são lidas. Não respondas a este e-mail.',
    hint: 'Para desativar os e-mails: Perfil → 📧 Notificações por e-mail.',
  },
}

function langOf(lang) {
  return MAIL_LANGS[String(lang || 'tr').slice(0, 2).toLowerCase()] || MAIL_LANGS.tr
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
}

// Ortak e-posta şablonu (başlık + içerik + "yanıtlamayın" notu)
function buildMail({ lang, name, heading, body, ctaUrl, ctaLabel }) {
  const t = langOf(lang)
  const html = `<div style="font-family:system-ui,'Segoe UI',Arial,sans-serif;background:#14161a;padding:24px">
  <div style="max-width:560px;margin:0 auto;background:#1b1e24;border:1px solid #2c313a;border-radius:12px;overflow:hidden">
    <div style="background:#d4af37;color:#14161a;padding:10px 16px;font-weight:800;letter-spacing:1px">${BRAND.name} — Total Battle Klanı</div>
    <div style="padding:18px 16px;color:#e8e8ea">
      <p style="margin:0 0 10px">${esc(t.hello(name))}</p>
      <h2 style="margin:0 0 10px;color:#f0d98a;font-size:18px">${esc(heading)}</h2>
      <div style="white-space:pre-wrap;line-height:1.55;background:#20242b;border:1px solid #2c313a;border-radius:8px;padding:12px">${esc(body)}</div>
      <p style="margin:16px 0 0"><a href="${ctaUrl}" style="background:#d4af37;color:#14161a;text-decoration:none;padding:10px 16px;border-radius:8px;font-weight:700;display:inline-block">${esc(ctaLabel)}</a></p>
    </div>
    <div style="padding:12px 16px;background:#181b20;color:#9aa0a6;font-size:12px;line-height:1.6;border-top:1px solid #2c313a">
      <b style="color:#e0b84a">⚠️ ${esc(t.noReplyTitle)}</b><br>${esc(t.noReply)}<br><br>${esc(t.hint)}
    </div>
  </div>
</div>`
  const text = `${t.hello(name)}\n\n${heading}\n\n${body}\n\n${ctaLabel}: ${ctaUrl}\n\n----------------\n⚠️ ${t.noReplyTitle}\n${t.noReply}\n${t.hint}\n`
  return { html, text }
}

// Son e-posta sonucunu meta/mailStatus'a yazar (Ayarlar sayfasında görünür)
async function writeMailStatus(patch) {
  await getFirestore()
    .doc('meta/mailStatus')
    .set(
      { lastAt: Date.now(), from: MAIL_FROM, mode: MAIL_MODE, ...patch },
      { merge: true },
    )
    .catch(() => {})
}

// ---------------------------------------------------------------------------
// Gönderen kimliğini Firestore'dan okur (admin panelinden değiştirilebilir).
// config/brand dokümanı yoksa/boşsa env/brand.js varsayılanına (MAIL_FROM)
// düşer. Her gönderimde okunur — değişiklik bir sonraki e-postada geçerli olur.
// ---------------------------------------------------------------------------
async function loadMailIdentity() {
  try {
    const snap = await getFirestore().doc('config/brand').get()
    const contact = snap.exists ? snap.data().contact || {} : {}
    return {
      from: contact.mailFrom || MAIL_FROM,
      replyTo: contact.mailReplyTo || MAIL_REPLY_TO,
    }
  } catch {
    return { from: MAIL_FROM, replyTo: MAIL_REPLY_TO }
  }
}

/**
 * Tek e-posta gönderir.
 * - SMTP_PASSWORD tanımlıysa: Nodemailer ile doğrudan Gmail SMTP üzerinden gönderir
 * - SMTP_PASSWORD tanımlı değilse: gönderim yapmaz ve hata durumu kaydedilir
 */
async function sendMail({ to, subject, html, text, type, uid }) {
  if (!to) return false
  const db = getFirestore()

  // Gönderen kimliği her seferinde Firestore'dan okunur (admin panelinden yönetilir)
  const identity = await loadMailIdentity()

  if (smtpTransport) {
    try {
      await smtpTransport.sendMail({
        from: identity.from,
        to,
        replyTo: identity.replyTo,
        subject,
        html,
        text,
      })
      return true
    } catch (e) {
      // Şifre veya mesaj içeriğini loglama; yalnızca SMTP hata sınıfı/kodu.
      const smtpCode = e && (e.code || e.responseCode) ? String(e.code || e.responseCode) : 'SMTP bağlantı/ kimlik doğrulama hatası'
      console.error('Gmail SMTP e-posta hatası:', smtpCode)
      await writeMailStatus({ sent: 0, failed: 1, skipped: 0, errors: [smtpCode] }).catch(() => {})
      return false
    }
  }

  // SMTP secret tanımlı değilse eski kuyruk sistemi kullanılmaz.
  // Bildirimin sessizce kaybolması yerine hata kaydedilir.
  throw new Error('SMTP_PASSWORD secret tanımlı değil')
}

/** users/{uid} tercihlerinden hedef e-posta adresini döner (yoksa hesap e-postası) */
function recipientOf(profile) {
  const prefs = profile.emailNotify || {}
  return String(prefs.to || profile.email || '').trim()
}

/** Duyuru → e-posta abonelerine gönderir (push kotasından bağımsız çalışır) */
async function sendAnnouncementEmails(data, announcementId) {
  const db = getFirestore()
  const usersSnap = await db.collection('users').get()
  const title = String(data.title || '').slice(0, 140)
  const body = String(data.body || '').slice(0, 4000)
  const url = `${SITE_URL}/announcements`

  let sent = 0
  let skipped = 0
  const errors = []

  for (const doc of usersSnap.docs) {
    const p = doc.data()
    if (p.status !== 'active') {
      skipped++
      continue
    }
    // Duyuru e-postaları tüm aktif kullanıcılara gider. Kullanıcının
    // e-posta bildirim tercihleri yalnızca sohbet bahsetme/yanıtlarını etkiler.
    const to = recipientOf(p)
    if (!to) {
      skipped++
      continue
    }

    const t = langOf(p.language)
    const subject = t.annSubject(title)
    const { html, text } = buildMail({
      lang: p.language,
      name: p.displayName,
      heading: t.annHeading,
      body: `${title}\n\n${body}`,
      ctaUrl: url,
      ctaLabel: t.openSite,
    })

    const ok = await sendMail({ to, subject, html, text, type: 'announcement', uid: doc.id })
    if (ok) sent++
    else if (errors.length < 5) errors.push(`${to}: gönderilemedi`)
  }

  console.log(
    `Duyuru e-postası (${announcementId}): ${sent} gönderildi, ${skipped} atlandı, mod=${MAIL_MODE}`,
  )
  await writeMailStatus({
    type: 'announcement',
    title,
    sent,
    skipped,
    errors: errors.length ? errors : null,
  })
}

/** Sohbet mesajı → bahsedilen ve yanıtlanan kullanıcılara e-posta gönderir */
async function sendChatEmails(msg, messageId) {
  const db = getFirestore()
  const authorUid = msg.authorUid
  const authorName = String(msg.authorName || 'Bir üye').slice(0, 60)
  const excerpt = String(msg.text || '').slice(0, 500)

  // uid → hangi türler (bahsetme öncelikli, aynı kişiye tek e-posta)
  const targets = new Map()
  const add = (uid, kind) => {
    if (!uid || uid === authorUid) return
    const cur = targets.get(uid) || []
    if (!cur.includes(kind)) cur.push(kind)
    targets.set(uid, cur)
  }

  for (const uid of msg.mentions || []) add(uid, 'mention')

  if (msg.replyTo && msg.replyTo.id) {
    try {
      const orig = await db.collection('messages').doc(String(msg.replyTo.id)).get()
      if (orig.exists) add(orig.get('authorUid'), 'reply')
    } catch {
      /* yanıtlanan mesaj silinmiş olabilir */
    }
  }

  if (targets.size === 0) return

  let sent = 0
  let skipped = 0
  const errors = []

  for (const [uid, kinds] of targets) {
    const us = await db.collection('users').doc(uid).get()
    if (!us.exists) {
      skipped++
      continue
    }
    const p = us.data()
    if (p.status !== 'active') {
      skipped++
      continue
    }
    const prefs = p.emailNotify || {}
    if (prefs.enabled !== true) {
      skipped++
      continue
    }
    const wantMention = kinds.includes('mention') && prefs.mentions !== false
    const wantReply = kinds.includes('reply') && prefs.replies !== false
    if (!wantMention && !wantReply) {
      skipped++
      continue
    }
    const to = recipientOf(p)
    if (!to) {
      skipped++
      continue
    }

    const isMention = wantMention
    const t = langOf(p.language)
    const subject = isMention ? t.mentionSubject(authorName) : t.replySubject(authorName)
    const heading = isMention ? t.mentionHeading(authorName) : t.replyHeading(authorName)
    const { html, text } = buildMail({
      lang: p.language,
      name: p.displayName,
      heading,
      body: excerpt,
      ctaUrl: `${SITE_URL}/chat`,
      ctaLabel: t.openSite,
    })

    const ok = await sendMail({
      to,
      subject,
      html,
      text,
      type: isMention ? 'mention' : 'reply',
      uid,
    })
    if (ok) sent++
    else if (errors.length < 5) errors.push(`${to}: gönderilemedi`)
  }

  console.log(
    `Sohbet e-postası (${messageId}): ${sent} gönderildi, ${skipped} atlandı, mod=${MAIL_MODE}`,
  )
  await writeMailStatus({
    type: 'chat',
    sent,
    skipped,
    errors: errors.length ? errors : null,
  })
}

// ---- 1) Duyuru bildirimi (günlük en fazla 5 push) ----
exports.sendTestMail = onCall(
  { secrets: ['SMTP_PASSWORD'] },
  async (request) => {
    if (!request.auth?.uid) throw new HttpsError('unauthenticated', 'Oturum açmanız gerekiyor.')
    const uid = request.auth.uid
    const userDoc = await getFirestore().collection('users').doc(uid).get()
    const p = userDoc.data() || {}
    const isAdmin = String(p.email || '').toLowerCase() === ADMIN_EMAIL
    if (!isAdmin && (p.status !== 'active' || !['admin', 'lider', 'kidemli'].includes(p.role))) {
      throw new HttpsError('permission-denied', 'Bu işlem için yönetici yetkisi gerekiyor.')
    }
    const to = recipientOf(p)
    if (!to) throw new HttpsError('failed-precondition', 'Profilinizde e-posta adresi bulunmuyor.')
    const name = String(p.displayName || 'PAR üyesi')
    const mail = buildMail({
      lang: p.language || 'tr', name,
      heading: '✅ PAR test e-postası',
      body: 'Gmail SMTP altyapısı başarıyla çalışıyor. Bu mesaj yalnızca bağlantı testidir.',
      ctaUrl: SITE_URL, ctaLabel: 'Siteyi Aç',
    })
    const ok = await sendMail({ to, subject: '${BRAND.name} — Gmail SMTP test e-postası', ...mail, type: 'test', uid })
    await writeMailStatus({ sent: ok ? 1 : 0, failed: ok ? 0 : 1, skipped: 0, errors: ok ? [] : ['Test e-postası gönderilemedi'] })
    if (!ok) {
      const status = await getFirestore().doc('meta/mailStatus').get().catch(() => null)
      const detail = status?.data()?.errors?.[0] || 'SMTP ayarlarını kontrol edin.'
      throw new HttpsError('internal', `Test e-postası gönderilemedi: ${detail}`)
    }
    return { ok: true, to: to.replace(/^(.).*(?=@)/, '$1•••') }
  },
)

// DİKKAT: v2 onDocumentCreated 2 parametre alır — opts, document anahtarıyla
// ilk nesnenin içinde verilir. Eski 3 argümanlı çağrıda handler yutuluyordu
// ve "TypeError: func is not a function" ile bildirimler hiç çalışmıyordu.
exports.onAnnouncementCreated = onDocumentCreated(
  { document: 'announcements/{id}', secrets: ['SMTP_PASSWORD'] },
  async (event) => {
  // firebase-functions v2: event.data bir DocumentSnapshot'tır — alanlara .data() ile erişilir
  const data = event.data?.data ? event.data.data() : null
  if (!data || !data.title) return

  // ---- E-posta bildirimleri (duyuru) — push kotasından BAĞIMSIZ çalışır ----
  // Tercihi açık olan aktif üyelere kendi dilinde e-posta gönderilir.
  await sendAnnouncementEmails(data, event.params.id).catch((e) =>
    console.error('Duyuru e-posta hatası:', e),
  )

  // ---- Günlük bildirim limiti: en fazla 5 duyuru bildirimi/gün (maliyet kontrolü) ----
  const DAILY_LIMIT = 5

  const today = new Date().toISOString().slice(0, 10)
  const limitRef = getFirestore().doc('meta/pushLimit')
  const allowed = await getFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(limitRef)
    const d = snap.data() || {}
    if (d.date !== today) {
      tx.set(limitRef, { date: today, count: 1 })
      return true
    }
    if ((d.count || 0) >= DAILY_LIMIT) return false
    tx.set(limitRef, { date: today, count: (d.count || 0) + 1 })
    return true
  })
  if (!allowed) {
    console.log(`Günlük bildirim limiti (${DAILY_LIMIT}) doldu — push gönderilmedi, duyuru yine de yayınlandı.`)
    await getFirestore()
      .doc('meta/pushStatus')
      .set(
        {
          lastAt: Date.now(),
          title: String(data.title).slice(0, 110),
          limitHit: true,
          errors: [`Günlük 5 bildirim limiti doldu (${today})`],
        },
        { merge: true },
      )
      .catch(() => {})
    return
  }

  const title = `${BRAND.name} — ${String(data.title).slice(0, 110)}`
  const body = String(data.body || '').slice(0, 200)

  // Tüm cihaz token'larını topla
  const usersSnap = await getFirestore().collection('users').get()
  const tokens = []
  for (const u of usersSnap.docs) {
    const tokensSnap = await getFirestore().collection('users').doc(u.id).collection('tokens').get()
    tokensSnap.forEach((t) => {
      const tok = t.get('token')
      if (tok) tokens.push({ uid: u.id, token: tok })
    })
  }

  // Teşhis bilgisi: son gönderim sonucunu meta/pushStatus'a yazar (Ayarlar sayfasında görünür)
  const statusRef = getFirestore().doc('meta/pushStatus')
  const writeStatus = (payload) =>
    statusRef.set({ lastAt: Date.now(), title, tokens: tokens.length, ...payload }, { merge: true }).catch(() => {})

  if (tokens.length === 0) {
    console.log('Kayıtlı token yok, bildirim gönderilmedi.')
    await writeStatus({ sent: 0, failed: 0, errors: ['Kayıtlı cihaz token bulunamadı'], limitHit: false })
    return
  }

  // FCM en fazla 500 token/multicast — parçalara böl
  let sent = 0
  let failed = 0
  const errors = []
  for (let i = 0; i < tokens.length; i += 500) {
    const chunk = tokens.slice(i, i + 500)
    try {
      const res = await getMessaging().sendEachForMulticast({
        tokens: chunk.map((c) => c.token),
        // NOT: 'notification' payload'ı KULLANMIYORUZ — FCM otomatik gösterim yapar ve
        // service worker ile çift bildirim oluşur. Görsel gösterimi bizim SW yapıyor (data payload).
        data: { title, body },
        webpush: {
          fcmOptions: { link: 'https://tbpar.web.app/announcements' },
        },
      })
      sent += res.successCount
      failed += res.failureCount
      // Geçersiz (süresi dolmuş) token'ları temizle + diğer hataları kaydet
      for (let j = 0; j < res.responses.length; j++) {
        const r = res.responses[j]
        if (r.success) continue
        const code = String(r.error && r.error.code)
        if (code.includes('registration-token-not-registered')) {
          await getFirestore()
            .collection('users')
            .doc(chunk[j].uid)
            .collection('tokens')
            .doc(chunk[j].token)
            .delete()
            .catch(() => {})
        } else if (errors.length < 5 && !errors.includes(code)) {
          errors.push(code + ': ' + String((r.error && r.error.message) || '').slice(0, 160))
        }
      }
      console.log(`${res.successCount}/${chunk.length} bildirim gönderildi.`)
    } catch (e) {
      failed += chunk.length
      console.error('FCM gönderim hatası:', e)
      if (errors.length < 5) errors.push('Gönderim hatası: ' + String(e.message || e).slice(0, 160))
    }
  }
  await writeStatus({ sent, failed, errors, limitHit: false })
  },
)

exports.onMessageCreated = onDocumentCreated(
  { document: 'messages/{id}', secrets: ['SMTP_PASSWORD'] },
  async (event) => {
  // ---- Sohbet mesajlarını 500'de tutar ----
  const MAX_CHAT_MESSAGES = 500
  const db = getFirestore()

  // ---- E-posta bildirimleri: bahsedilen (@) ve yanıtlanan kullanıcılar ----
  const msg = event.data?.data ? event.data.data() : null
  if (msg) {
    await sendChatEmails(msg, event.params.id).catch((e) => console.error('Sohbet e-posta hatası:', e))
  }
  const countSnap = await db.collection('messages').count().get()
  const count = countSnap.data().count
  if (count <= MAX_CHAT_MESSAGES) return

  const excess = count - MAX_CHAT_MESSAGES
  const oldSnap = await db.collection('messages').orderBy('createdAt', 'asc').limit(excess).get()
  const batch = db.batch()
  oldSnap.forEach((d) => batch.delete(d.ref))
  await batch.commit()
  console.log(`${excess} eski sohbet mesajı silindi (toplam ${count} -> ${MAX_CHAT_MESSAGES}).`)
  },
)

// ===========================================================================
// ETKİNLİK TAKVİMİ (syncEvents)
// ---------------------------------------------------------------------------
// Kaynak: https://totalcalculator.org/events.php (CORS izni yok → istemci
// doğrudan çekemez; burada sunucu tarafında çekilir ve parse edilir).
// Sayfadaki "X days Yh Zm" kalan süreler SUNUCU anına göre hesaplanır;
// biz bunları mutlak nextStart timestamp'ine çevirip Firestore'a yazarız.
// Böylece istemci canlıgeri sayımı her zaman doğru yapar.
// Tazeleme: doc 24 saatten eskiyse istemci çağrıdığında yenilenir (lazy).
// ===========================================================================
const EVENTS_URL = 'https://totalcalculator.org/events.php'
const EVENTS_DOC = 'events/schedule'
const EVENTS_TTL_MS = 24 * 60 * 60 * 1000

function decodeEntities(s) {
  return s
    .replace(/&#039;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
}

// Sayfadaki <pre> bloğundan kategori/etkinlik listesini parse eder.
function parseEventSchedule(html) {
  const preMatch = html.match(/<pre[^>]*class="code-block"[^>]*>([\s\S]*?)<\/pre>/i)
    || html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i)
  if (!preMatch) throw new Error('events page: <pre> block not found')

  // Her </span> yeni satır başlatsın; diğer etiketleri at, HTML varlıklarını çöz
  const text = preMatch[1]
    .replace(/<\/span>/gi, '\n')
    .replace(/<[^>]+>/g, '')
  const lines = decodeEntities(text)
    .split('\n')
    .map((l) => l.replace(/\s+$/, '').replace(/^\s+/, ''))
    .filter((l) => l.length > 0)

  const categories = []
  let cat = null
  let prev = ''

  const DUR_RE = /((?:\d+\s+days?\s*)?(?:\d+h)?(?:\d+m)?)$/

  for (const line of lines) {
    if (/^=+$/.test(line)) {
      // Başlıktan hemen sonra ==== gelir → önceki satır kategori adıdır
      const title = prev
      const key = (title.split(/\s+/)[0] || title).toLowerCase().replace(/[^a-z]/g, '')
      cat = { key, title, current: null, items: [] }
      categories.push(cat)
      prev = ''
      continue
    }
    if (/^CURRENT:/i.test(line)) {
      if (cat) cat.current = line.replace(/^CURRENT:\s*/i, '').trim()
      continue
    }
    // "Shadow Invasion     1 day 8h41m" → ad + kalan süre
    const m = line.match(/^(.*?)\s{2,}(.+)$/)
    if (m && cat) {
      const dur = DUR_RE.exec(m[2].trim())
      const durStr = dur ? dur[1] : ''
      if (durStr) {
        cat.items.push({ name: m[1].trim(), duration: durStr })
      }
    }
    prev = line
  }
  return categories.filter((c) => c.items.length > 0)
}

// "1 day 8h41m" / "8h41m" / "1 day 41m" → milisaniye
function durationToMs(dur) {
  let ms = 0
  const d = /(\d+)\s+days?/.exec(dur)
  if (d) ms += parseInt(d[1], 10) * 86400000
  const h = /(\d+)h/.exec(dur)
  if (h) ms += parseInt(h[1], 10) * 3600000
  const m = /(\d+)m/.exec(dur)
  if (m) ms += parseInt(m[1], 10) * 60000
  return ms
}

exports.syncEvents = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Giriş yapman gerekiyor.')
  }
  const db = getFirestore()
  const ref = db.doc(EVENTS_DOC)

  // 24 saat içinde tazelendiyse tekrar çekme
  const snap = await ref.get()
  const existing = snap.exists ? snap.data() : null
  if (existing && existing.fetchedAt && Date.now() - existing.fetchedAt < EVENTS_TTL_MS) {
    return { updated: false, fetchedAt: existing.fetchedAt }
  }

  const res = await fetch(EVENTS_URL, { redirect: 'follow' })
  if (!res.ok) throw new HttpsError('unavailable', `events source failed: ${res.status}`)
  const html = await res.text()

  const parsed = parseEventSchedule(html)
  if (parsed.length === 0) throw new HttpsError('internal', 'events parse produced no categories')

  const fetchedAt = Date.now()
  const categories = parsed.map((c) => ({
    key: c.key,
    title: c.title,
    current: c.current,
    // Kalan süreler fetch anına göre → mutlak başlangıca çevir
    items: c.items.map((it) => ({
      name: it.name,
      nextStart: fetchedAt + durationToMs(it.duration),
    })),
  }))

  await ref.set({ fetchedAt, source: EVENTS_URL, categories })
  console.log(`Etkinlik takvimi güncellendi: ${categories.length} kategori.`)
  return { updated: true, fetchedAt }
})

// ===========================================================================
// EPIC ARMY STACKING CALCULATOR (calcEpic)
// ---------------------------------------------------------------------------
// Kaynak: https://totalcalculator.org/epic.php (CORS izni yok → istemci
// doğrudan çekemez; form değerleri sunucuda query string'e çevrilip sayfa
// çekilir, <h2 id="output"> altındaki <pre> bloğu satır satır parse edilir).
// ===========================================================================
const EPIC_URL = 'https://totalcalculator.org/epic.php'

function decodeEntities(s) {
  return s
    .replace(/&#039;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
}

// Form değerleri → query string (checkbox true ise "name=on")
function buildEpicQuery(values) {
  const parts = []
  for (const [k, v] of Object.entries(values)) {
    if (!/^[a-z0-9_]{1,32}$/i.test(k)) continue // alan adı doğrulaması
    if (v === true || v === 'on') {
      parts.push(`${k}=on`)
    } else if (typeof v === 'string') {
      const val = v.trim()
      if (val !== '') parts.push(`${k}=${encodeURIComponent(val)}`)
    }
  }
  parts.push('submit=')
  return parts.join('&')
}

// <pre class="code-block"> içindeki <span> satırlarını {cls, text} dizisine çevirir
function parseEpicOutput(html) {
  const m = html.match(
    /<h2[^>]*id="output"[^>]*>[\s\S]*?<pre[^>]*class="code-block"[^>]*>([\s\S]*?)<\/pre>/i,
  )
  if (!m) return null
  const spans = [...m[1].matchAll(/<span class="([^"]*)">([\s\S]*?)<\/span>/g)]
  if (spans.length === 0) return null
  return spans.map((s) => ({
    cls: s[1].split(/\s+/)[0] || 'even',
    text: decodeEntities(s[2].replace(/<[^>]+>/g, '')).replace(/\n+$/, ''),
  }))
}

exports.calcEpic = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Giriş yapman gerekiyor.')
  }
  const values = request.data?.values
  if (!values || typeof values !== 'object' || Array.isArray(values)) {
    throw new HttpsError('invalid-argument', 'Form değerleri gerekli.')
  }

  const qs = buildEpicQuery(values)
  if (qs.length > 8000) throw new HttpsError('invalid-argument', 'Form çok uzun.')

  const res = await fetch(`${EPIC_URL}?${qs}`, { redirect: 'follow' })
  if (!res.ok) throw new HttpsError('unavailable', `epic calculator failed: ${res.status}`)
  const html = await res.text()

  const lines = parseEpicOutput(html)
  if (!lines) throw new HttpsError('internal', 'Output block not found in response')

  return { lines, url: `${EPIC_URL}?${qs}` }
})

// ===========================================================================
// EPIC STACK CALCULATOR — calc2 (k122.net/eps)
// ---------------------------------------------------------------------------
// Kaynak: https://k122.net/eps — form POST ile aynı sayfaya gönderilir; yanıt
// aynı HTML + <div class='troops'> kartlarıdır (ad, Health, adet, resim).
// CORS izni yok → istemci doğrudan çekemez; sunucuda POST edilip parse edilir.
// ===========================================================================
const EPS_URL = 'https://k122.net/eps'

function parseEpsOutput(html) {
  const re =
    /<div class='troops'>[\s\S]*?<p>([^<]*)<span class='info'>\(([^)]*)\)<\/span><\/p><img class='thumbnail' src='([^']*)'><div class='count'>([^<]*)<\/div>/g
  const items = []
  let m
  while ((m = re.exec(html)) !== null) {
    items.push({
      name: m[1].trim(),
      health: m[2].trim(),
      img: new URL(m[3], EPS_URL).toString(),
      count: m[4].trim(),
    })
  }
  return items
}

exports.calcEps = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Giriş yapman gerekiyor.')
  }
  const v = request.data?.values
  if (!v || typeof v !== 'object' || Array.isArray(v)) {
    throw new HttpsError('invalid-argument', 'Form değerleri gerekli.')
  }

  // Sayısal alanlar: g/s 1-9, m 3-9, tier 1-4; leadership sadece rakam/virgül
  const intIn = (raw, min, max, dflt) => {
    const n = parseInt(String(raw ?? '').trim(), 10)
    return Number.isFinite(n) && n >= min && n <= max ? String(n) : String(dflt)
  }
  const values = {
    g: intIn(v.g, 1, 9, 1),
    gt: intIn(v.gt, 1, 4, 1),
    s: intIn(v.s, 1, 9, 1),
    st: intIn(v.st, 1, 4, 1),
    m: intIn(v.m, 3, 9, 3),
    mt: intIn(v.mt, 1, 4, 1),
    l: String(v.l ?? '').replace(/[^0-9.,\s]/g, '').slice(0, 16),
  }

  const body = new URLSearchParams({ ...values, calculateTroops: 'Show Troops »' })
  const res = await fetch(EPS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    redirect: 'follow',
  })
  if (!res.ok) throw new HttpsError('unavailable', `k122.net failed: ${res.status}`)
  const html = await res.text()

  const items = parseEpsOutput(html)
  if (items.length === 0) throw new HttpsError('internal', 'eps output not found')

  return { items, url: EPS_URL }
})

// ===========================================================================
// PHOTO TEMİZLİĞİ — süresi dolan fotoğrafları otomatik siler
// ---------------------------------------------------------------------------
// Her fotoğraf yüklemesinde expiresAt alanı bulunur (etkinliğin storageDays'i).
// Bu zamanlanmış fonksiyon her gün 03:00'te süresi dolan kayıtları ve
// Storage'daki karşılık gelen dosyaları kalıcı olarak siler (alan verimliliği).
// ===========================================================================
exports.cleanupPhotos = onSchedule(
  { schedule: 'every day 03:00', timeZone: 'UTC', retryCount: 0 },
  async () => {
    const db = getFirestore()
    const bucket = getStorage().bucket()
    const now = Date.now()

    const snap = await db.collection('photoUploads').where('expiresAt', '<', now).get()
    let deleted = 0
    for (const d of snap.docs) {
      const data = d.data()
      if (data.storagePath) {
        await bucket.file(data.storagePath).delete().catch(() => {})
      }
      await d.ref.delete()
      deleted++
    }
    console.log(`Fotoğraf temizliği: ${deleted} süresi dolan fotoğraf silindi.`)
    return { deleted }
  },
)

/**
 * Migration: proofEvents/proofUploads → photoEvents/photoUploads
 * Storage yolları proofs/ → photos/ formatına çevrilir.
 * Tüm event/ upload kayıtları ID'leriyle korunaklı kopyalanır.
 */
exports.migrateProofsToPhotos = async () => {
  const admin = require('firebase-admin')
  initializeApp()
  const db = getFirestore()
  const bucket = getStorage().bucket()

  console.log('Migration started: proofEvents/proofUploads → photoEvents/photoUploads')

  // 1. Tüm proofEvents'i photoEvents'e kopyala
  const proofEventsSnap = await db.collection('proofEvents').get()
  let migrated = 0

  for (const doc of proofEventsSnap.docs) {
    const data = doc.data()
    const oldPath = data.storagePath || ''
    const newPath = oldPath.replace(/^proofs\//, 'photos/')

    await db.collection('photoEvents').doc(doc.id).set({
      ...data,
      storagePath: newPath,
    })
    migrated++
  }
  console.log(`Migrated ${migrated} proofEvents → photoEvents`)

  // 2. Tüm proofUploads'ı photoUploads'e kopyala
  const proofUploadsSnap = await db.collection('proofUploads').get()
  let migrated2 = 0

  for (const doc of proofUploadsSnap.docs) {
    const data = doc.data()
    const oldPath = data.storagePath || ''
    const newPath = oldPath.replace(/^proofs\//, 'photos/')

    const [oldName] = oldPath.split('/').reverse()
    const [newName] = newPath.split('/').reverse()

    if (oldName && newName) {
      await bucket.file(oldName).copy(bucket.file(newName))
    }

    await db.collection('photoUploads').doc(doc.id).set({
      ...data,
      storagePath: newPath,
    })
    migrated2++
  }
  console.log(`Migrated ${migrated2} proofUploads → photoUploads`)

  console.log('Migration complete!')
}

