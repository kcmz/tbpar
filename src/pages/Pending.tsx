import { Navigate } from 'react-router-dom'
import { useBrand } from '../contexts/BrandContext'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'

export default function Pending() {
  const { t } = useTranslation()
  const { brand } = useBrand()
  const { profile, logout } = useAuth()

  // Profil aktif hale geldiyse (yönetici onayladıysa) otomatik ana sayfaya dön
  if (profile?.status === 'active') {
    return <Navigate to="/" replace />
  }

  if (profile?.status === 'blocked') {
    return (
      <div className="auth-page">
        <div className="auth-card card">
          <h1>{t('auth.blockedTitle')}</h1>
          <p>{t('auth.blocked')}</p>
          <button className="btn btn-ghost" onClick={logout}>
            {t('nav.logout')}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-page">
      <div className="auth-card card">
        <img src={brand.assets.logo} alt={brand.name} className="auth-logo" />
        <h1>{t('auth.pendingTitle')}</h1>
        <p>{t('auth.pending')}</p>
        <button className="btn btn-ghost" onClick={logout}>
          {t('nav.logout')}
        </button>
      </div>
    </div>
  )
}
