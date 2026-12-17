import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import { useNotificationToggle } from '../hooks/useNotificationToggle'

export default function NotificationBell() {
  const { t } = useTranslation()
  const { profile } = useAuth()
  // Header'da hata METNİ gösterilmez: yalnızca uyarı rozeti (badge) görünür.
  // Detay, Profilim → Bildirimler birleşik kartındaki notif-note içinde açılır.
  const { on, busy, toggle, error, permission } = useNotificationToggle()

  if (!profile) return null
  const warn = error || permission === 'denied'

  return (
    <div className="notif-wrap">
      <button
        className={`btn btn-ghost notif-btn ${on ? 'notif-on' : 'notif-off'}`}
        onClick={toggle}
        disabled={busy}
        title={on ? t('notif.disable') : t('notif.enable')}
        aria-label={on ? t('notif.disable') : t('notif.enable')}
      >
        {on ? '🔔' : '🔕'}
        <span className="notif-label">{on ? t('notif.on') : t('notif.off')}</span>
        {warn && (
          <span className="notif-warn-badge" role="img" aria-label={t('notif.notifWarnTitle')} title={t('notif.notifWarnTitle')}>
            ⚠️
          </span>
        )}
      </button>
    </div>
  )
}

