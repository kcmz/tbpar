import { useEffect, useState, useMemo } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  collection,
  query,
  where,
  onSnapshot,
  doc,
  deleteDoc,
  setDoc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import { uploadPhoto, deletePhoto } from '../lib/proofs'
import { useClanRoster, type RosterMember } from '../hooks/useClanRoster'
import RosterTable from '../components/RosterTable'
import type { ProofEvent, ProofUpload } from '../types'

/** Photo event detail: member list + photo upload + photo viewing */
export default function PhotosEvent() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()
  const { profile, isManager } = useAuth()
  const { roster } = useClanRoster()

  const [event, setEvent] = useState<PhotoEvent | null>(null)
  const [uploads, setUploads] = useState<PhotoUpload[]>([])
  const [missing, setMissing] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [preview, setPreview] = useState<PhotoUpload | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    if (!id) return
    return onSnapshot(doc(db, 'proofEvents', id), (snap) => {
      if (!snap.exists()) {
        setMissing(true)
        return
      }
      setEvent({ id: snap.id, ...(snap.data() as Omit<PhotoEvent, 'id'>) })
    })
  }, [id])

  useEffect(() => {
    if (!id) return
    const q = query(collection(db, 'proofUploads'), where('eventId', '==', id))
    return onSnapshot(q, (snap) => {
      setUploads(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<PhotoUpload, 'id'>) })))
    })
  }, [id])

  const uploadByUid = useMemo(() => {
    const map = new Map<string, PhotoUpload>()
    for (const u of uploads) map.set(u.uid, u)
    return map
  }, [uploads])

  // Yükleme özeti: site üyeleri arasında kim yükledi / kim yüklemedi
  const summary = useMemo(() => {
    const siteMembers = roster.filter((m) => m.siteUser)
    let done = 0
    for (const m of siteMembers) {
      if (uploadByUid.has(m.siteUser!.uid)) done++
    }
    return { done, missing: siteMembers.length - done, total: siteMembers.length }
  }, [roster, uploadByUid])

  async function handleFile(file: File | undefined) {
    if (!file || !event || !profile || !id) return
    setUploading(true)
    setMsg(null)
    try {
      await uploadPhoto(id, profile.uid, profile.displayName, file, event.storageDays)
      setMsg({ ok: true, text: t('photos.uploaded') })
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : t('common.error') })
    } finally {
      setUploading(false)
    }
  }

  async function handleDeleteUpload(u: PhotoUpload) {
    if (!confirm(t('photos.confirmDelete'))) return
    await deletePhoto(u.id, u.storagePath)
  }

  async function handleToggleStatus() {
    if (!event || !id) return
    const next = event.status === 'open' ? 'closed' : 'open'
    await setDoc(doc(db, 'proofEvents', id), { status: next }, { merge: true })
  }

  async function handleDeleteEvent() {
    if (!event || !id) return
    if (!confirm(t('photos.confirmDeleteEvent'))) return
    await Promise.all(uploads.map((u) => deletePhoto(u.id, u.storagePath)))
    await deleteDoc(doc(db, 'proofEvents', id))
    navigate('/proofs')
  }

  if (missing) {
    return (
      <div className="page">
        <p className="empty-msg">{t('photos.notFound')}</p>
        <Link to="/photos" className="link-btn">← {t('common.back')}</Link>
      </div>
    )
  }

  if (!event) {
    return <div className="page-loading">{t('common.loading')}</div>
  }

  const mine = profile ? uploadByUid.get(profile.uid) : null


  return (
    <div className="page">
      <div className="section-head">
        <button className="btn btn-ghost btn-small" onClick={() => navigate('/proofs')}>
          ← {t('common.back')}
        </button>
        <h1>📸 {event.title}</h1>
        {isManager && (
          <div className="form-actions">
            <button className="btn btn-small btn-ghost" onClick={handleToggleStatus}>
              {event.status === 'open' ? t('photos.closeEvent') : t('photos.reopenEvent')}
            </button>
            <button className="btn btn-small btn-danger" onClick={handleDeleteEvent}>
              {t('photos.deleteEvent')}
            </button>
          </div>
        )}
      </div>

      {event.description && <p className="profile-hint">{event.description}</p>}
      <p className="cs-muted">
        {t('photos.storageDaysLabel')}: {event.storageDays} {t('photos.days')} •{' '}
        {new Date(event.createdAt).toLocaleDateString(i18n.language)}
      </p>

      <div className="proof-summary">
        <div className="proof-summary-item">
          <span className="proof-summary-num ok">{summary.done}</span>
          <span className="proof-summary-label">{t('photos.summaryUploaded')}</span>
        </div>
        <div className="proof-summary-item">
          <span className="proof-summary-num pending">{summary.missing}</span>
          <span className="proof-summary-label">{t('photos.summaryNotUploaded')}</span>
        </div>
        <div className="proof-summary-item">
          <span className="proof-summary-num">{summary.total}</span>
          <span className="proof-summary-label">{t('photos.summaryTotal')}</span>
        </div>
      </div>
      {event.status === 'open' && profile && (
        <div className="card proof-upload-card">
          {mine ? (
            <div className="proof-upload-done">
              <span className="success-msg">✅ {t('photos.alreadyUploaded')}</span>
              <button className="link-btn" onClick={() => setPreview(mine)}>
                {t('photos.viewMyPhoto')}
              </button>
              <label className="btn btn-ghost btn-small" style={{ cursor: 'pointer' }}>
                {t('photos.replacePhoto')}
                <input type="file" accept="image/*" hidden onChange={(e) => handleFile(e.target.files?.[0])} />
              </label>
              <button className="btn btn-small btn-danger" onClick={() => handleDeleteUpload(mine)}>
                🗑 {t('photos.deletePhoto')}
              </button>
            </div>
          ) : (
            <label className="btn btn-gold" style={{ cursor: 'pointer' }}>
              {uploading ? t('common.loading') : `📤 ${t('photos.uploadPhoto')}`}
              <input
                type="file"
                accept="image/*"
                hidden
                disabled={uploading}
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </label>
          )}
          {msg && <p className={msg.ok ? 'success-msg' : 'error-msg'}>{msg.text}</p>}
        </div>
      )}

      <section className="section">
        <RosterTable
          roster={roster}
          extra={[
            {
              header: t('photos.photo'),
              render: (m) => {
                const u = m.siteUser ? uploadByUid.get(m.siteUser.uid) : null
                return u ? (
                  <span className="proof-cell">
                    <button className="btn btn-small btn-gold" onClick={() => setPreview(u)}>
                      ✅ OK
                    </button>
                    <span className="proof-uploaded-at">
                      {new Date(u.uploadedAt).toLocaleString(i18n.language)}
                    </span>
                  </span>
                ) : (
                  <span className="cs-muted">—</span>
                )
              },
            },
            ...(isManager
              ? [
                  {
                    header: '',
                    render: (m: RosterMember) => {
                      const u = m.siteUser ? uploadByUid.get(m.siteUser.uid) : null
                      return u ? (
                        <button className="btn btn-small btn-danger" onClick={() => handleDeleteUpload(u)}>
                          🗑
                        </button>
                      ) : null
                    },
                  },
                ]
              : []),
          ]}
        />
      </section>

      {preview && (
        <div className="modal-backdrop" onClick={() => setPreview(null)}>
          <div className="modal-card proof-preview-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <h3>{preview.userName}</h3>
              <button className="modal-close" onClick={() => setPreview(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
            <div className="proof-preview-body">
              <img src={preview.downloadUrl} alt={preview.userName} className="proof-preview-img" />
              {isManager && (
                <button
                  className="btn btn-small btn-danger"
                  onClick={() => {
                    handleDeleteUpload(preview)
                    setPreview(null)
                  }}
                >
                  🗑 {t('photos.deletePhoto')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

