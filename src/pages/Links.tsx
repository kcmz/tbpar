import { useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import type { QuickLink } from '../types'

interface LinkForm {
  title: string
  url: string
  description: string
}
const EMPTY: LinkForm = { title: '', url: '', description: '' }

export default function Links() {
  const { t } = useTranslation()
  const { isManager, profile } = useAuth()
  const [items, setItems] = useState<QuickLink[]>([])
  const [form, setForm] = useState<LinkForm>(EMPTY)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  useEffect(() => {
    const q = query(collection(db, 'links'), orderBy('createdAt', 'asc'))
    return onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuickLink, 'id'>) })))
    })
  }, [])

  // Sıralama: yönetimde belirlenen order (yoksa createdAt) — ana sayfa da bunu kullanır
  const sorted = [...items].sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt))

  // ↑/↓ ile sıralama: iki satırın order değerini takas eder
  async function move(l: QuickLink, dir: -1 | 1) {
    const i = sorted.findIndex((x) => x.id === l.id)
    const j = i + dir
    if (j < 0 || j >= sorted.length) return
    const a = sorted[i]
    const b = sorted[j]
    try {
      await Promise.all([
        updateDoc(doc(db, 'links', a.id), { order: b.order ?? b.createdAt }),
        updateDoc(doc(db, 'links', b.id), { order: a.order ?? a.createdAt }),
      ])
    } catch {
      // ağ/izin hatası — sessiz geç
    }
  }

  function startEdit(l: QuickLink) {
    setEditingId(l.id)
    setForm({ title: l.title, url: l.url, description: l.description })
    setShowForm(true)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingId(null)
    setForm(EMPTY)
    setShowForm(false)
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const url = form.url.startsWith('http') ? form.url : `https://${form.url}`
    if (editingId) {
      await updateDoc(doc(db, 'links', editingId), { title: form.title, url, description: form.description })
    } else {
      await addDoc(collection(db, 'links'), {
        title: form.title,
        url,
        description: form.description,
        createdAt: Date.now(),
        createdBy: profile?.uid ?? '',
      })
    }
    cancelEdit()
  }

  async function handleDelete(l: QuickLink) {
    if (confirm(t('links.confirmDelete'))) {
      await deleteDoc(doc(db, 'links', l.id))
    }
  }

  return (
    <div className="page">
      <div className="section-head">
        <h1>{t('links.title')}</h1>
        {isManager && !showForm && (
          <button className="btn btn-gold" onClick={() => setShowForm(true)}>
            + {t('links.new')}
          </button>
        )}
      </div>

      {isManager && showForm && (
        <form className="card admin-form" onSubmit={handleSubmit}>
          <h3>{editingId ? t('links.edit') : t('links.new')}</h3>
          <label>
            {t('links.titleLabel')}
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </label>
          <label>
            {t('links.urlLabel')}
            <input type="url" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} required />
          </label>
          <label>
            {t('links.descLabel')}
            <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <div className="form-actions">
            <button className="btn btn-gold">{t('links.save')}</button>
            <button type="button" className="btn btn-ghost" onClick={cancelEdit}>
              {t('links.cancel')}
            </button>
          </div>
        </form>
      )}

      {items.length === 0 ? (
        <p className="empty-msg">{t('links.empty')}</p>
      ) : (
        <>
          <div className="table-scroll">
            <table className="admin-table links-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>{t('links.titleLabel')}</th>
                  <th>{t('links.urlLabel')}</th>
                  <th>{t('links.descLabel')}</th>
                  {isManager && <th>↕</th>}
                </tr>
              </thead>
              <tbody>
                {sorted.map((l, i) => (
                  <tr key={l.id}>
                    <td className="links-order">{i + 1}</td>
                    <td>
                      <a href={l.url} target="_blank" rel="noopener noreferrer">
                        {l.title}
                      </a>
                    </td>
                    <td className="links-url">{l.url}</td>
                    <td className="links-desc">{l.description}</td>
                    {isManager && (
                      <td>
                        <span className="link-actions">
                          <button
                            type="button"
                            className="btn btn-small btn-ghost"
                            title="↑"
                            disabled={i === 0}
                            onClick={() => move(l, -1)}
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="btn btn-small btn-ghost"
                            title="↓"
                            disabled={i === sorted.length - 1}
                            onClick={() => move(l, 1)}
                          >
                            ↓
                          </button>
                          <button className="btn btn-small btn-ghost" onClick={() => startEdit(l)}>
                            ✏️ {t('links.edit')}
                          </button>
                          <button className="btn btn-small btn-danger" onClick={() => handleDelete(l)}>
                            {t('links.delete')}
                          </button>
                        </span>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {isManager && <p className="profile-hint links-order-hint">↕ {t('links.orderHint')}</p>}
        </>
      )}
    </div>
  )
}

