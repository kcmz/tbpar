import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import { useNotificationToggle } from '../hooks/useNotificationToggle'
import { useUserDevices, removeDevice, type DeviceInfo } from '../hooks/useUserDevices'
import { openChestStats } from '../components/ChestStatsModal'
import LanguageSwitcher from '../components/LanguageSwitcher'

// Cihaz platformundan kısa etiket üretir
function deviceLabel(platform: string): { icon: string; name: string } {
  const p = platform.toLowerCase()
  if (/iphone|ipad|ios/.test(p)) return { icon: '📱', name: 'iOS' }
  if (/android/.test(p)) return { icon: '📱', name: 'Android' }
  if (/windows/.test(p)) return { icon: '💻', name: 'Windows' }
  if (/mac os/.test(p)) return { icon: '💻', name: 'macOS' }
  if (/linux/.test(p)) return { icon: '💻', name: 'Linux' }
  return { icon: '💻', name: 'Tarayıcı' }
}

/**
 * Token kaydındaki user-agent'tan tarayıcı + cihaz türünü çıkarır.
 * Örn: "Windows • Chrome", "Android • Edge (Mobil)"
 */
function deviceBrowser(platform: string, t: (k: string) => string): string {
  const p = platform.toLowerCase()
  // Tarayıcı (sıralama önemli: edge/opr/samsung ua içinde "chrome" da geçer)
  let browser: string
  if (/edg/.test(p)) browser = t('notif.deviceEdge')
  else if (/opr\/|opera/.test(p)) browser = t('notif.deviceOpera')
  else if (/samsungbrowser/.test(p)) browser = t('notif.deviceSamsung')
  else if (/firefox|fxios/.test(p)) browser = t('notif.deviceFirefox')
  else if (/crios|chrome/.test(p)) browser = t('notif.deviceChrome')
  else if (/safari/.test(p) || /iphone|ipad/.test(p)) browser = t('notif.deviceSafari')
  else browser = t('notif.deviceOther')
  // Cihaz türü
  let kind: string | null = null
  if (/mobi|iphone|android/.test(p)) kind = t('notif.deviceMobile')
  else if (/ipad|tablet/.test(p)) kind = t('notif.deviceTablet')
  else if (/windows|mac os|linux|x11/.test(p)) kind = t('notif.deviceDesktop')
  return kind ? `${browser} • ${kind}` : browser
}

// Profil sayfası:
//  - Üye (uye): kullanıcı adını değiştirebilir → otomatik onaya düşer (pending)
//  - Kıdemli / Lider / Admin: kullanıcı adını direkt değiştirir
export default function Profile() {
  const { t, i18n } = useTranslation()
  const { profile, isManager, isLider, myRole } = useAuth()
  const notif = useNotificationToggle()
  const devices = useUserDevices(profile?.uid)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [blocked, setBlocked] = useState(false)
  // E-posta bildirim tercihleri (users/{uid}.emailNotify) — varsayılan KAPALI
  const [mailPrefs, setMailPrefs] = useState({
    enabled: false,
    announcements: true,
    mentions: true,
    replies: true,
    to: '',
  })
  const [mailBusy, setMailBusy] = useState(false)
  const [mailMsg, setMailMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const mailInitFor = useRef<string | null>(null)

  // Profil yüklendiğinde (veya kullanıcı değiştiğinde) kayıtlı tercihleri forma yansıt
  useEffect(() => {
    if (!profile || mailInitFor.current === profile.uid) return
    mailInitFor.current = profile.uid
    const p = profile.emailNotify
    setMailPrefs({
      enabled: p?.enabled === true,
      announcements: p?.announcements !== false,
      mentions: p?.mentions !== false,
      replies: p?.replies !== false,
      to: p?.to ?? '',
    })
  }, [profile])

  if (!profile) return null
  const { uid, displayName, status } = profile
  const statusKey =
    status === 'pending'
      ? 'profilePage.status_pending'
      : status === 'blocked'
        ? 'profilePage.status_blocked'
        : 'profilePage.status_active'
  const effectiveRole = myRole ?? 'uye'
  const isPrivileged = isManager && (isLider || effectiveRole === 'kidemli')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (!n || n === displayName || busy) return
    if (n.length < 3) {
      setError(t('profile.tooShort'))
      return
    }
    setError('')
    setSaved(false)
    setBusy(true)
    try {
      const data = isPrivileged ? { displayName: n } : { displayName: n, status: 'pending' as const }
      await updateDoc(doc(db, 'users', uid), data)
      setName('')
      if (isPrivileged) setSaved(true)
      else setBlocked(true)
    } catch {
      setError(t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  // E-posta bildirim tercihlerini kaydet (rules yalnızca emailNotify alanına izin verir)
  async function saveMailPrefs(e: FormEvent) {
    e.preventDefault()
    if (mailBusy) return
    setMailBusy(true)
    setMailMsg(null)
    try {
      await updateDoc(doc(db, 'users', uid), {
        emailNotify: {
          enabled: mailPrefs.enabled,
          announcements: mailPrefs.announcements,
          mentions: mailPrefs.mentions,
          replies: mailPrefs.replies,
          to: mailPrefs.to.trim(),
        },
      })
      setMailMsg({ ok: true, text: t('mailPrefs.saved') })
    } catch {
      setMailMsg({ ok: false, text: t('common.error') })
    } finally {
      setMailBusy(false)
    }
  }

  return (
    <div className="page">
      <div className="section-head">
        <h1>👤 {t('profilePage.title')}</h1>
        {/* Dil seçimi — profil sayfasından yönetilir */}
        <LanguageSwitcher />
      </div>

      {/* ── ① Üst ızgara: kompakt kullanıcı kartı + Sandık verilerim ── */}
      <div className="profile-grid">
        <section className="card profile-card profile-user-compact">
          <div className="puc-top">
            <div className="puc-id">
              <span className="profile-avatar" aria-hidden="true">
                {displayName.charAt(0).toUpperCase()}
              </span>
              <div>
                <div className="puc-name">{displayName}</div>
                <div className="puc-status">
                  {myRole} • {t(statusKey)} • {profile.email}
                </div>
              </div>
            </div>
          </div>

          <form className="puc-name-form" onSubmit={handleSubmit}>
            {!isPrivileged && <p className="profile-hint">{t('profilePage.changeHint')}</p>}
            <div className="puc-form-row">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                minLength={3}
                maxLength={30}
                required
                placeholder={t('profilePage.newName')}
                aria-label={t('profilePage.newName')}
              />
              <button
                className="btn btn-gold btn-small"
                disabled={busy || name.trim().length < 3 || name.trim() === displayName}
              >
                {t('profilePage.save')}
              </button>
            </div>
            {error && <p className="error-msg">{error}</p>}
            {saved && <p className="success-msg">{t('profilePage.saved')}</p>}
            {blocked && <p className="error-msg">{t('profilePage.sentToApproval')}</p>}
          </form>
        </section>

        <section className="card profile-card profile-chest-card">
          <span className="profile-label">🏆 {t('chestStats.title')}</span>
          <p className="profile-hint">{t('chestStats.profileHint')}</p>
          <button className="btn btn-gold btn-small" onClick={openChestStats}>
            {t('chestStats.myStats')}
          </button>
        </section>
      </div>

      {/* ② Bildirimler + cihazlar (birleşik; hata metni gösterilmez) */}
      <div className="card profile-card profile-notif-unified">
        <div className="profile-na-row">
          <div className="pnr-text">
            <span className="profile-label">
              {notif.on ? '🔔' : '🔕'} {t('notif.title')}
            </span>
            <p className="profile-hint">{notif.on ? t('notif.onHint') : t('notif.offHint')}</p>
            <p className="profile-hint">{t('notif.devices', { count: devices.length })}</p>
            <p className="profile-hint">{t('notif.desktopTip')}</p>
          </div>
          <button className="btn btn-gold" onClick={notif.toggle} disabled={notif.busy}>
            {notif.on ? t('notif.disable') : t('notif.enable')}
          </button>
        </div>

        {devices.length > 0 && (
          <ul className="device-list">
            {devices.map((d: DeviceInfo) => {
              const { icon, name } = deviceLabel(d.platform)
              const browser = deviceBrowser(d.platform, t)
              return (
                <li key={d.id} className={d.current ? 'current' : ''}>
                  <span className="device-info">
                    {icon} <b>{name}</b>
                    <span className="device-browser">{browser}</span>
                    <span className="device-date">
                      {d.createdAt
                        ? new Date(d.createdAt).toLocaleDateString(i18n.language, {
                            day: 'numeric',
                            month: 'short',
                          })
                        : ''}
                      {d.current ? ` • ${t('notif.thisDevice')}` : ''}
                    </span>
                  </span>
                  <button
                    className="btn btn-small btn-danger"
                    title={t('notif.removeDevice')}
                    onClick={async () => {
                      if (!confirm(t('notif.confirmRemoveDevice'))) return
                      await removeDevice(profile.uid, d.id)
                    }}
                  >
                    🗑 {t('notif.remove')}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {devices.length > 0 && <p className="profile-hint">{t('notif.devicesHint')}</p>}

        {(notif.error || notif.permission === 'denied') && (
          <p className="error-msg notif-note">
            {notif.permission === 'denied'
              ? t('notif.deniedShort')
              : notif.pushCode === 'push-service'
                ? t('notif.pushServiceErrShort')
                : t('notif.errorHint')}
          </p>
        )}
      </div>

      {/* E-posta bildirim tercihleri (duyuru / bahsetme / yanıt) */}
      <form className="card profile-card mail-prefs" onSubmit={saveMailPrefs}>
        <span className="profile-label">📧 {t('mailPrefs.title')}</span>
        <p className="profile-hint">{t('mailPrefs.hint')}</p>

        <label className="mail-toggle">
          <input
            type="checkbox"
            checked={mailPrefs.enabled}
            onChange={(e) => setMailPrefs((p) => ({ ...p, enabled: e.target.checked }))}
          />
          <b>{t('mailPrefs.enable')}</b>
        </label>

        <div className={`mail-sub${mailPrefs.enabled ? '' : ' off'}`}>
          <label className="mail-toggle">
            <input
              type="checkbox"
              disabled={!mailPrefs.enabled}
              checked={mailPrefs.announcements}
              onChange={(e) => setMailPrefs((p) => ({ ...p, announcements: e.target.checked }))}
            />
            📢 {t('mailPrefs.announcements')}
          </label>
          <label className="mail-toggle">
            <input
              type="checkbox"
              disabled={!mailPrefs.enabled}
              checked={mailPrefs.mentions}
              onChange={(e) => setMailPrefs((p) => ({ ...p, mentions: e.target.checked }))}
            />
            💬 {t('mailPrefs.mentions')}
          </label>
          <label className="mail-toggle">
            <input
              type="checkbox"
              disabled={!mailPrefs.enabled}
              checked={mailPrefs.replies}
              onChange={(e) => setMailPrefs((p) => ({ ...p, replies: e.target.checked }))}
            />
            ↩️ {t('mailPrefs.replies')}
          </label>
          <label className="mail-field">
            {t('mailPrefs.address')}
            <input
              type="email"
              value={mailPrefs.to}
              disabled={!mailPrefs.enabled}
              placeholder={profile.email}
              onChange={(e) => setMailPrefs((p) => ({ ...p, to: e.target.value }))}
            />
            <span className="profile-hint">{t('mailPrefs.addressHint', { email: profile.email })}</span>
          </label>
        </div>

        <div className="form-actions">
          <button className="btn btn-gold" disabled={mailBusy}>
            {t('links.save')}
          </button>
        </div>
        {mailMsg && <p className={mailMsg.ok ? 'success-msg' : 'error-msg'}>{mailMsg.text}</p>}
        <p className="profile-hint mail-noreply">X {t('mailPrefs.noReply')}</p>
      </form>

      {/* Eski ayri kartlar kaldirildi */}
    </div>
  )
}
