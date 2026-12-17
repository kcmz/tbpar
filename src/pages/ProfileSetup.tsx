import { useState, type FormEvent } from 'react'
import { useBrand } from '../contexts/BrandContext'
import { useTranslation } from 'react-i18next'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'

// Google ile kayıt olan kullanıcıdan oyuncu adı zorunlu alınır (siteye geçmeden önce)
export default function ProfileSetup() {
  const { t } = useTranslation()
  const { brand } = useBrand()
  const { profile, logout } = useAuth()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const uid = profile?.uid

  if (!profile) return null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const n = name.trim()
    if (n.length < 3) {
      setError(t('profile.tooShort'))
      return
    }
    setError('')
    setBusy(true)
    try {
      if (!uid) throw new Error('no-uid')
      await updateDoc(doc(db, 'users', uid), {
        displayName: n,
        needsName: false,
      })
    } catch {
      setError(t('common.error'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card card">
        <img src={brand.assets.logo} alt={brand.name} className="auth-logo" />
        <h1>{t('profile.title')}</h1>
        <p className="profile-hint">{t('profile.hint')}</p>
        <form onSubmit={handleSubmit}>
          <label>
            {t('profile.nameLabel')}
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              minLength={3}
              maxLength={30}
              required
              autoFocus
            />
          </label>
          {error && <p className="error-msg">{error}</p>}
          <button className="btn btn-gold btn-block" disabled={busy || name.trim().length < 3}>
            {t('profile.save')}
          </button>
        </form>
        <button className="link-btn" onClick={logout}>
          {t('nav.logout')}
        </button>
      </div>
    </div>
  )
}
