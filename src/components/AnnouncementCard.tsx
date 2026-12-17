import { useTranslation } from 'react-i18next'
import type { Announcement } from '../types'

const CAT_CLASS: Record<Announcement['category'], string> = {
  general: 'cat-general',
  event: 'cat-event',
  war: 'cat-war',
  important: 'cat-important',
}

export default function AnnouncementCard({
  item,
  onEdit,
  onDelete,
}: {
  item: Announcement
  onEdit?: (a: Announcement) => void
  onDelete?: (a: Announcement) => void
}) {
  const { t, i18n } = useTranslation()
  const date = new Date(item.createdAt).toLocaleString(i18n.language, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })

  return (
    <article className={`card announcement ${item.pinned ? 'pinned' : ''}`}>
      <div className="card-head">
        <span className={`badge ${CAT_CLASS[item.category]}`}>{t(`announcements.${item.category}`)}</span>
        {item.pinned && <span className="badge badge-pin">📌</span>}
        <span className="card-date">{date}</span>
      </div>
      <h3 className="card-title">{item.title}</h3>
      <p className="card-body">{item.body}</p>
      <div className="card-foot">
        <span className="card-author">{item.authorName}</span>
        {onEdit && onDelete && (
          <span className="card-actions">
            <button className="btn btn-small btn-ghost" onClick={() => onEdit(item)}>
              {t('announcements.edit')}
            </button>
            <button className="btn btn-small btn-danger" onClick={() => onDelete(item)}>
              {t('announcements.delete')}
            </button>
          </span>
        )}
      </div>
    </article>
  )
}
