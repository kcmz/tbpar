import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import { extractShareCode, GUARD_TARGET_KEYS } from '../lib/chesttracker'
import BrandAdminCard from '../components/BrandAdminCard'

interface PushStatus {
  lastAt?: number
  title?: string
  tokens?: number
  sent?: number
  failed?: number
  errors?: string[]
  limitHit?: boolean
}

interface PushLimit {
  date?: string
  count?: number
}

// E-posta gönderim durumu (meta/mailStatus) — Cloud Functions yazar
interface MailStatus {
  lastAt?: number
  from?: string
  mode?: string // 'api' | 'queue'
  type?: string
  title?: string
  sent?: number
  skipped?: number
  errors?: string[] | null
}

/**
 * Ayarlar sayfası — yöneticiler (Lider/Kıdemli/Admin) için site ayarları.
 * Sandık verileri (ChestTracker) paylaşım linki buradan düzenlenir;
 * 🏆 Sandık Verilerim butonu bu linkten veri okur.
 */
export default function Settings() {
  const { t, i18n } = useTranslation()
  const { profile, isManager } = useAuth()
  const [chestUrl, setChestUrl] = useState('')
  const [chestMeta, setChestMeta] = useState<{ updatedAt?: number; updatedBy?: string } | null>(null)
  const [guardTargets, setGuardTargets] = useState<Record<string, string>>({})
  const [chestSaving, setChestSaving] = useState(false)
  const [chestMsg, setChestMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [pushStatus, setPushStatus] = useState<PushStatus | null>(null)
  const [pushLimit, setPushLimit] = useState<PushLimit | null>(null)
  const [mailStatus, setMailStatus] = useState<MailStatus | null>(null)
  const [mailTestState, setMailTestState] = useState<{ busy: boolean; msg?: string; ok?: boolean }>({ busy: false })
  // Aktif sekme: 'theme' (Tema) | 'chest' (ChestTracker) | 'notif' (Bildirim)
  const [tab, setTab] = useState<'theme' | 'chest' | 'notif'>('theme')

  useEffect(() => {
    if (!isManager) return
    const unsub1 = onSnapshot(doc(db, 'meta', 'pushStatus'), (snap) => {
      setPushStatus((snap.data() as PushStatus) ?? null)
    })
    const unsub2 = onSnapshot(doc(db, 'meta', 'pushLimit'), (snap) => {
      setPushLimit((snap.data() as PushLimit) ?? null)
    })
    const unsub3 = onSnapshot(doc(db, 'meta', 'mailStatus'), (snap) => {
      setMailStatus((snap.data() as MailStatus) ?? null)
    })
    return () => {
      unsub1()
      unsub2()
      unsub3()
    }
  }, [isManager])

  useEffect(() => {
    if (!isManager) return
    return onSnapshot(doc(db, 'settings', 'chesttracker'), (snap) => {
      const data = snap.data() as {
        url?: string
        updatedAt?: number
        updatedBy?: string
        guardTargets?: Record<string, number | string>
      } | undefined
      setChestUrl(data?.url ?? '')
      setChestMeta(data ? { updatedAt: data.updatedAt, updatedBy: data.updatedBy } : null)
      if (data?.guardTargets) {
        setGuardTargets(
          Object.fromEntries(
            GUARD_TARGET_KEYS.map((k) => [k, String((data.guardTargets as Record<string, unknown>)[k] ?? '')]),
          ),
        )
      }
    })
  }, [isManager])

  if (!isManager) {
    return (
      <div className="page">
        <p className="empty-msg">{t('admin.noPermission')}</p>
      </div>
    )
  }

  async function saveChest(e: FormEvent) {
    e.preventDefault()
    const url = chestUrl.trim()
    if (!extractShareCode(url)) {
      setChestMsg({ ok: false, text: t('settings.chestInvalid') })
      return
    }
    setChestSaving(true)
    setChestMsg(null)
    try {
      const targets: Record<string, number> = {}
      for (const k of GUARD_TARGET_KEYS) {
        const v = Number(guardTargets[k] ?? '')
        if (Number.isFinite(v) && v > 0) targets[k] = v
      }
      await setDoc(
        doc(db, 'settings', 'chesttracker'),
        {
          url,
          updatedAt: Date.now(),
          updatedBy: profile?.displayName ?? '',
          guardTargets: targets,
        },
        { merge: true },
      )
      setChestMsg({ ok: true, text: t('settings.chestSaved') })
    } catch {
      setChestMsg({ ok: false, text: t('common.error') })
    } finally {
      setChestSaving(false)
    }
  }

  async function sendTestMail() {
    setMailTestState({ busy: true })
    try {
      const fn = httpsCallable<unknown, { ok: boolean; to: string }>(getFunctions(), 'sendTestMail')
      const result = await fn({})
      setMailTestState({ busy: false, ok: true, msg: `Test e-postası gönderildi: ${result.data.to}` })
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code).replace('functions/', '') : ''
      const message = typeof error === 'object' && error && 'message' in error ? String(error.message) : ''
      setMailTestState({ busy: false, ok: false, msg: message || (code === 'internal' ? 'Test e-postası gönderilemedi. SMTP ayarlarını kontrol edin.' : 'Test e-postası gönderilemedi.') })
    }
  }

  return (
    <div className="page settings-page">
      <div className="section-head">
        <h1>⚙️ {t('settings.title')}</h1>
      </div>

      <div className="settings-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'theme'}
          className={`settings-tab ${tab === 'theme' ? 'active' : ''}`}
          onClick={() => setTab('theme')}
        >
          🎨 {t('settings.tabTheme')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'chest'}
          className={`settings-tab ${tab === 'chest' ? 'active' : ''}`}
          onClick={() => setTab('chest')}
        >
          🏆 {t('settings.tabChest')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'notif'}
          className={`settings-tab ${tab === 'notif' ? 'active' : ''}`}
          onClick={() => setTab('notif')}
        >
          🔔 {t('settings.tabNotif')}
        </button>
      </div>

      {/* --- Sekme: Tema (Marka & Tema). Component yalnızca sabit admin'e görünür. --- */}
      {tab === 'theme' && <BrandAdminCard />}

      {/* --- Sekme: ChestTracker --- */}
      {tab === 'chest' && (
      <section className="section">
        <h2>🏆 {t('settings.chestTitle')}</h2>
        <form className="card admin-form settings-form" onSubmit={saveChest}>
          <p className="profile-hint">{t('settings.chestHint')}</p>
          <label>
            {t('settings.chestUrlLabel')}
            <input
              type="url"
              value={chestUrl}
              onChange={(e) => setChestUrl(e.target.value)}
              placeholder="https://chesttracker.com/counts/G4UE8JWYL4"
            />
          </label>

          {/* Guard seviyeye özel hedefler */}
          <label className="settings-label-block">
            {t('settings.guardTargetsLabel')}
            <p className="cs-muted">{t('settings.guardTargetsHint')}</p>
            <div className="guard-targets-grid">
              {GUARD_TARGET_KEYS.map((k) => (
                <div key={k} className="guard-target-item">
                  <label className="guard-target-label">{k}</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    value={guardTargets[k] ?? ''}
                    onChange={(e) => setGuardTargets({ ...guardTargets, [k]: e.target.value })}
                    placeholder="0"
                  />
                </div>
              ))}
            </div>
          </label>
          {chestMeta?.updatedAt && (
            <p className="cs-muted">
              {t('settings.chestUpdated')} {new Date(chestMeta.updatedAt).toLocaleString(i18n.language)}
              {chestMeta.updatedBy ? ` • ${chestMeta.updatedBy}` : ''}
            </p>
          )}
          {chestMsg && <p className={chestMsg.ok ? 'success-msg' : 'error-msg'}>{chestMsg.text}</p>}
          <div className="form-actions">
            <button className="btn btn-gold" disabled={chestSaving}>
              {t('links.save')}
            </button>
          </div>
        </form>
      </section>
      )}

      {/* --- Sekme: Bildirim (Push + E-posta) --- */}
      {tab === 'notif' && (
      <>
      <section className="section">
        <h2>🔔 {t('settings.pushTitle')}</h2>
        <div className="card admin-form settings-form">
          <p className="profile-hint">{t('settings.pushHint')}</p>
          <ul className="push-status-list">
            <li>
              <span>{t('settings.pushLimitToday')}</span>
              <b>
                {pushLimit?.date === new Date().toISOString().slice(0, 10) ? (pushLimit?.count ?? 0) : 0} / 5
              </b>
            </li>
            <li>
              <span>{t('settings.pushDevices')}</span>
              <b>{pushStatus?.tokens ?? '—'}</b>
            </li>
            <li>
              <span>{t('settings.pushLastSend')}</span>
              <b>
                {pushStatus?.lastAt
                  ? new Date(pushStatus.lastAt).toLocaleString(i18n.language)
                  : t('settings.pushNever')}
              </b>
            </li>
            {pushStatus?.lastAt && (
              <li>
                <span>{t('settings.pushResult')}</span>
                <b>
                  ✔ {pushStatus.sent ?? 0} · ✖ {pushStatus.failed ?? 0}
                </b>
              </li>
            )}
          </ul>
          {pushStatus?.errors && pushStatus.errors.length > 0 && (
            <div className="push-errors">
              <p className="error-msg">{t('settings.pushErrors')}</p>
              <ul>
                {pushStatus.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* E-posta bildirim altyapısı durumu (Cloud Functions → meta/mailStatus) */}
      <section className="section">
        <h2>📧 {t('settings.mailTitle')}</h2>
        <div className="card admin-form settings-form">
          <p className="profile-hint">{t('settings.mailHint')}</p>
          <ul className="push-status-list">
            <li>
              <span>{t('settings.mailMode')}</span>
              <b>
                {mailStatus?.mode === 'smtp'
                  ? t('settings.mailModeSmtp')
                  : mailStatus?.mode === 'smtp-missing'
                    ? t('settings.mailModeMissing')
                    : '—'}
              </b>
            </li>
            <li>
              <span>{t('settings.mailFrom')}</span>
              <b className="settings-mail-from">PAR Klanı &lt;tbparklan@gmail.com&gt;</b>
            </li>
            <li>
              <span>{t('settings.mailLast')}</span>
              <b>
                {mailStatus?.lastAt
                  ? `${new Date(mailStatus.lastAt).toLocaleString(i18n.language)} · ✔ ${mailStatus.sent ?? 0} · ${t('settings.mailSkipped')} ${mailStatus.skipped ?? 0}`
                  : t('settings.pushNever')}
              </b>
            </li>
          </ul>
          <div className="form-actions">
            <button type="button" className="btn btn-gold" disabled={mailTestState.busy} onClick={sendTestMail}>
              {mailTestState.busy ? 'Gönderiliyor…' : 'Test e-postası gönder'}
            </button>
          </div>
          {mailTestState.msg && <p className={mailTestState.ok ? 'success-msg' : 'error-msg'}>{mailTestState.msg}</p>}
          {mailStatus?.errors && mailStatus.errors.length > 0 && (
            <div className="push-errors">
              <p className="error-msg">{t('settings.mailErrors')}</p>
              <ul>
                {mailStatus.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>
      </>
      )}
    </div>
  )
}
