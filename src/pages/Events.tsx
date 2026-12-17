import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEvents, formatRemaining } from '../hooks/useEvents'

export default function Events() {
  const { t } = useTranslation()
  const { schedule, loading, error } = useEvents()
  const [now, setNow] = useState(Date.now())

  // Canlıgeri sayım
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])

  const dayShort = t('events.dayShort')

  // Kategoriler: içindekiler en yakın başlangıca göre sıralı; current olan etiketlenir
  const categories = useMemo(() => {
    if (!schedule) return []
    return schedule.categories.map((c) => ({
      ...c,
      items: [...c.items].sort((a, b) => a.nextStart - b.nextStart),
    }))
  }, [schedule])

  return (
    <div className="page">
      <div className="section-head">
        <h1>🗓️ {t('events.title')}</h1>
        <span className="chat-limit">{t('events.subtitle')}</span>
      </div>

      {loading && <p className="empty-msg">{t('events.loading')}</p>}
      {!loading && error && !schedule && <p className="error-msg">{t('events.error')}</p>}
      {!loading && !schedule && !error && <p className="empty-msg">{t('events.empty')}</p>}

      {categories.map((c) => (
        <section className="section" key={c.key}>
          <div className="section-head">
            {/* Çeviri yoksa kaynaktaki ham başlık kullanılır */}
            <h2>{t(`events.cat.${c.key}`, { defaultValue: c.title })}</h2>
          </div>
          <div className="event-list">
            {c.items.map((e) => {
              const isCurrent = c.current !== null && e.name === c.current
              const past = e.nextStart <= now
              return (
                <div
                  key={e.name}
                  className={`card event-row${isCurrent ? ' event-current' : ''}${
                    past ? ' event-past' : ''
                  }`}
                >
                  <span className="event-name">{e.name}</span>
                  {isCurrent ? (
                    <span className="event-tag event-tag-current">{t('events.current')}</span>
                  ) : (
                    <span className="event-tag">{t('events.upcoming')}</span>
                  )}
                  <span className="event-time">
                    {past ? '—' : formatRemaining(e.nextStart - now, dayShort)}
                  </span>
                </div>
              )
            })}
          </div>
        </section>
      ))}

      {schedule && (
        <p className="events-note">
          ℹ️ {t('events.note')} · {t('events.source')}:{' '}
          <a href={schedule.source} target="_blank" rel="noopener noreferrer">
            {new URL(schedule.source).hostname}
          </a>
        </p>
      )}
    </div>
  )
}