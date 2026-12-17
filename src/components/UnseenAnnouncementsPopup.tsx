import { useTranslation } from 'react-i18next'
import { updateDoc, doc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import type { Announcement } from '../types'

function UnseenCard({ item }: { item: Announcement }) {
  const { t, i18n } = useTranslation()
  const date = new Date(item.createdAt).toLocaleDateString(i18n.language, {
    day: 'numeric', month: 'short', year: 'numeric',
  })
  const CAT_CLASS: Record<Announcement['category'], string> = {
    general: 'cat-general',
    event: 'cat-event',
    war: 'cat-war',
    important: 'cat-important',
  }
  return (
    <article className={`unseen-card ${item.pinned ? 'unseen-new' : ''}`}>
      <div className="unseen-card-head">
        <span className={`unseen-cat ${CAT_CLASS[item.category]}`}>{t(`announcements.${item.category}`)}</span>
        {item.pinned && <span className="unseen-cat" style={{ borderColor: 'var(--red-bright)', color: 'var(--red-bright)' }}>📌 Sabitlenmiş</span>}
        <span className="unseen-date">{date}</span>
      </div>
      <h3 className="unseen-title">{item.title}</h3>
      <p className="unseen-body">{item.body}</p>
    </article>
  )
}

export default function UnseenAnnouncementsPopup({ items, onClose, uid }: { items: Announcement[]; onClose: () => void; uid: string }) {
  const { t } = useTranslation()
  async function handleClose() {
    if (uid) {
      try {
        await updateDoc(doc(db, 'users', uid), { announcementsSeenAt: Date.now() }).catch(() => {})
      } catch {
        // ignore
      }
    }
    if (onClose) onClose()
  }
  return (
    <div className="unseen-popup-overlay" onClick={handleClose}>
      <div className="unseen-popup" onClick={(e) => e.stopPropagation()}>
        <div className="unseen-popup-head">
          <h2>📜 {t('announcements.title')}</h2>
          <button className="btn btn-gold btn-small" onClick={handleClose}>{t('common.close')}</button>
        </div>
        <div className="unseen-popup-body">
          {items.map((item) => (
            <UnseenCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </div>
  )
}
