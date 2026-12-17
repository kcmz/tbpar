import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  collection,
  query,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import AnnouncementCard from '../components/AnnouncementCard'
import type { Announcement } from '../types'

interface FormData {
  title: string
  body: string
  category: Announcement['category']
  pinned: boolean
}

const EMPTY: FormData = { title: '', body: '', category: 'general', pinned: false }

export default function Announcements() {
  const { t } = useTranslation()
  const { isManager, profile } = useAuth()
  const [items, setItems] = useState<Announcement[]>([])
  const [editing, setEditing] = useState<Announcement | null>(null)
  const [form, setForm] = useState<FormData>(EMPTY)
  const [showForm, setShowForm] = useState(false)

  useEffect(() => {
    // Duyurular sayfası açıldığında "görüldü" olarak işaretle (rozet sıfırlanır)
    if (!profile) return
    const now = Date.now()
    updateDoc(doc(db, 'users', profile.uid), { announcementsSeenAt: now }).catch(() => {})
  }, [profile?.uid])

  useEffect(() => {
    // pinned alanı olmayan (konsoldan eklenen) duyurular da görünsün diye
    // yalnızca createdAt ile sorgulanır, sabitleme istemci tarafında sıralanır
    const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'), limit(200))
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as Omit<Announcement, 'id'>
        return { id: d.id, ...data, pinned: data.pinned ?? false }
      })
      list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt)
      setItems(list)
    })
  }, [])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (editing) {
      const { title, body, category, pinned } = form
      await updateDoc(doc(db, 'announcements', editing.id), { title, body, category, pinned })
    } else {
      await addDoc(collection(db, 'announcements'), {
        ...form,
        createdAt: Date.now(),
        createdBy: profile?.uid ?? '',
        authorName: profile?.displayName ?? '',
      })
    }
    setForm(EMPTY)
    setEditing(null)
    setShowForm(false)
  }

  function startEdit(a: Announcement) {
    setEditing(a)
    setForm({ title: a.title, body: a.body, category: a.category, pinned: a.pinned })
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handleDelete(a: Announcement) {
    if (confirm(t('announcements.confirmDelete'))) {
      await deleteDoc(doc(db, 'announcements', a.id))
    }
  }

  return (
    <div className="page">
      <div className="section-head">
        <h1>{t('announcements.title')}</h1>
        {isManager && (
          <button
            className="btn btn-gold"
            onClick={() => {
              setEditing(null)
              setForm(EMPTY)
              setShowForm((s) => !s)
            }}
          >
            + {t('announcements.new')}
          </button>
        )}
      </div>

      {isManager && showForm && (
        <form className="card admin-form" onSubmit={handleSubmit}>
          <label>
            {t('announcements.titleLabel')}
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </label>
          <label>
            {t('announcements.bodyLabel')}
            <textarea
              rows={5}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
              required
            />
          </label>
          <div className="form-row">
            <label>
              {t('announcements.categoryLabel')}
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as Announcement['category'] })}
              >
                <option value="general">{t('announcements.general')}</option>
                <option value="event">{t('announcements.event')}</option>
                <option value="war">{t('announcements.war')}</option>
                <option value="important">{t('announcements.important')}</option>
              </select>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={form.pinned}
                onChange={(e) => setForm({ ...form, pinned: e.target.checked })}
              />
              {t('announcements.pinned')}
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-gold">
              {t('announcements.save')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { setShowForm(false); setEditing(null) }}>
              {t('announcements.cancel')}
            </button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <p className="empty-msg">{t('announcements.empty')}</p>
      ) : (
        <div className="grid">
          {items.map((a) => (
            <AnnouncementCard
              key={a.id}
              item={a}
              onEdit={isManager ? startEdit : undefined}
              onDelete={isManager ? handleDelete : undefined}
            />
          ))}
        </div>
      )}
    </div>
  )
}
