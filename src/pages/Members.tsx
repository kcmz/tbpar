import { useTranslation } from 'react-i18next'
import { useClanRoster } from '../hooks/useClanRoster'
import RosterTable from '../components/RosterTable'

/**
 * Üyeler sayfası — ChestTracker gerçek zamanlı oyuncu listesi ile
 * site üyelerini tek bir tabloda birleştirir (kim üye olmuş, kim olmamış).
 */
export default function Members() {
  const { t } = useTranslation()
  const { roster, loading, error } = useClanRoster()

  const matched = roster.filter((r) => r.siteUser && r.player).length
  const left = roster.filter((r) => r.siteUser && !r.player).length

  return (
    <div className="page">
      <div className="section-head">
        <h1>{t('members.title')}</h1>
        <span className="member-count">
          {t('roster.summary', { matched, left })}
        </span>
      </div>

      {loading && <div className="page-loading">{t('common.loading')}</div>}
      {error && <p className="empty-msg">{error}</p>}
      {!loading && !error && <RosterTable roster={roster} />}
    </div>
  )
}


