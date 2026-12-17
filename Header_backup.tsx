import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { collection, query, orderBy, onSnapshot, addDoc, doc, setDoc, deleteDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import type { ProofEvent } from '../types'

/** KanÄ±t (SS) etkinlikleri listesi â€” kÄ±demli/lider/admin oluÅŸturur, Ã¼yeler yÃ¼kler */
export default function Proofs() {
  const { t, i18n } = useTranslation()
  const { profile, isManager } = useAuth()
  const [events, setEvents] = useState<ProofEvent[]>([])
  const [showForm, setShowForm] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [storageDays, setStorageDays] = useState('30')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    const q = query(collection(db, 'proofEvents'), orderBy('createdAt', 'desc'))
    return onSnapshot(q, (snap) => {
      setEvents(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ProofEvent, 'id'>) })))
    })
  }, [])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    if (!title.trim()) return
    setBusy(true)
    setMsg(null)
    try {
      await addDoc(collection(db, 'photoEvents'), {
        title: title.trim(),
        description: description.trim(),
        createdAt: Date.now(),
        createdBy: profile?.uid ?? '',
        authorName: profile?.displayName ?? '',
        storageDays: Math.max(1, Number(storageDays) || 30),
        deleteOnExpiry,
        status: 'open',
      })
      setTitle('')
      setDescription('')
      setStorageDays('30')
      setDeleteOnExpiry(true)
      setShowForm(false)
      setMsg({ ok: true, text: t('photos.created') })
    } catch {
      setMsg({ ok: false, text: t('common.error') })
    } finally {
      setBusy(false)
    }
  }

  async function handleEdit(ev: PhotoEvent) {
    if (!isManager) return
    setEditingId(ev.id)
    setEditTitle(ev.title)
  }

  async function handleSaveEdit() {
    if (!editingId || !editTitle.trim()) return
    setBusy(true)
    try {
      await setDoc(doc(db, 'photoEvents', editingId), { title: editTitle.trim() }, { merge: true })
      const navigate = useNavigate()
      navigate(`/photos/${editingId}`)
      setEditingId(null)
      setEditTitle('')
      setMsg({ ok: true, text: t('photos.created') })
    } catch {
      setMsg({ ok: false, text: t('common.error') })
    } finally {
      setBusy(false)
    }
  }

  async function handleDeleteEvent(ev: PhotoEvent) {
    if (!confirm(t('photos.confirmDeleteEvent'))) return
    try {
      await deleteDoc(doc(db, 'photoEvents', ev.id))
      setMsg({ ok: true, text: 'Event deleted.' })
    } catch {
      setMsg({ ok: false, text: t('common.error') })
    }
  }

  return (
    <div className="page">
      <div className="section-head">
        <h1>ðŸ“¸ {t('photos.title')}</h1>
        {isManager && !showForm && (
          <button className="btn btn-gold" onClick={() => setShowForm(true)}>
            + {t('photos.new')}
          </button>
        )}
      </div>

      {isManager && showForm && (
        <form className="card admin-form" onSubmit={handleCreate}>
          <h3>{t('photos.new')}</h3>
          <label>
            {t('photos.eventTitle')}
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('photos.titlePlaceholder')} />
          </label>
          <label>
            {t('photos.eventDesc')}
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
          </label>
          <label>
            {t('photos.storageDaysLabel')}
            <input type="number" min="1" max="365" value={storageDays} onChange={(e) => setStorageDays(e.target.value)} />
            <span className="profile-hint">{t('photos.storageDaysHint')}</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <input
              type="checkbox"
              checked={deleteOnExpiry}
              onChange={(e) => setDeleteOnExpiry(e.target.checked)}
            />
            <span>{t('photos.deleteOnExpiry')}</span>
          </label>
          <span className="profile-hint">{t('photos.deleteOnExpiryHint')}</span>
          {msg && <p className={msg.ok ? 'success-msg' : 'error-msg'}>{msg.text}</p>}
          <div className="form-actions">
            <button className="btn btn-gold" disabled={busy}>
              {t('links.save')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>
              {t('common.cancel')}
            </button>
          </div>
        </form>
      )}

      {events.length === 0 ? (
        <p className="empty-msg">{t('photos.empty')}</p>
      ) : (
        <div className="proof-events-grid">
          {events.map((ev) => (
            <Link
              key={ev.id}
              to={`/photos/${ev.id}`}
              className={`proof-event-btn${ev.status === 'open' ? ' open' : ' closed'}`}
            >
              <span className="proof-event-emoji" aria-hidden="true">ðŸ“¸</span>
              <span className="proof-event-title">{ev.title}</span>
              {ev.description && <span className="proof-event-desc">{ev.description}</span>}
              <span className={`event-tag ${ev.status === 'open' ? 'event-tag-current' : ''}`}>
                {ev.status === 'open' ? t('photos.open') : t('photos.closed')}
              </span>
              <span className="cs-muted proof-event-author">
                {ev.authorName} Â· {new Date(ev.createdAt).toLocaleDateString(i18n.language)}
              </span>
              {isManager && editingId !== ev.id && (
                <button
                  className="btn btn-small btn-ghost"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    handleEdit(ev)
                  }}
                >
                  âœï¸ {t('photos.editEvent')}
                </button>
              )}
              {isManager && editingId !== ev.id && (
                <button
                  className="btn btn-small btn-danger"
                  onClick={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    handleDeleteEvent(ev)
                  }}
                >
                  ðŸ—‘ {t('photos.deleteEvent')}
                </button>
              )}
              {editingId === ev.id && (
                <div className="edit-inline">
                  <input
                    className="edit-input"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    autoFocus
                  />
                  <button className="btn btn-small btn-gold" onClick={handleSaveEdit}>
                    {t('links.save')}
                  </button>
                  <button
                    className="btn btn-small btn-ghost"
                    onClick={() => {
                      setEditingId(null)
                      setEditTitle('')
                    }}
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}
