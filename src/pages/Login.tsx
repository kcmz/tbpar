import { useState, type FormEvent } from 'react'
import { useBrand } from '../contexts/BrandContext'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  GoogleAuthProvider,
} from 'firebase/auth'
import { auth } from '../lib/firebase'
import { useEffect } from 'react'

export default function Login() {
  const { t } = useTranslation()
  const { brand } = useBrand()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [resetMsg, setResetMsg] = useState('')

  // Redirect ile gelen Google girişinin sonucu (popup başarısız olursa yedek yol)
  useEffect(() => {
    getRedirectResult(auth).catch(() => {})
  }, [])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await signInWithEmailAndPassword(auth, email, password)
      navigate('/')
    } catch {
      setError(t('auth.loginError'))
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogle() {
    setError('')
    setBusy(true)
    try {
      const provider = new GoogleAuthProvider()
      provider.setCustomParameters({ prompt: 'select_account' })
      await signInWithPopup(auth, provider)
      navigate('/')
    } catch (e: unknown) {
      const code = (e as { code?: string })?.code ?? ''
      // Kullanıcı popup'ı kapattıysa sessizce geç
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setBusy(false)
        return
      }
      // Popup engellendi/açılamadı → tam sayfa yönlendirmesiyle tekrar dene
      try {
        const provider = new GoogleAuthProvider()
        provider.setCustomParameters({ prompt: 'select_account' })
        await signInWithRedirect(auth, provider)
        // redirect sonrası sayfa yenilenir; buraya gelinmez
        return
      } catch (e2: unknown) {
        const code2 = (e2 as { code?: string })?.code ?? ''
        setError(
          code === 'auth/unauthorized-domain' || code2 === 'auth/unauthorized-domain'
            ? 'Bu alan adı için Google girişi yetkisiz. Lütfen yöneticiyle iletişime geçin.'
            : `${t('auth.loginError')} [${code || code2}]`,
        )
      }
    } finally {
      setBusy(false)
    }
  }

  async function handleReset() {
    if (!email) return
    try {
      await sendPasswordResetEmail(auth, email)
      setResetMsg(t('auth.resetSent'))
    } catch {
      setError(t('auth.resetError'))
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card card">
        <img src={brand.assets.logo} alt={brand.name} className="auth-logo" />
        <h1>{t('auth.loginTitle')}</h1>
        <form onSubmit={handleSubmit}>
          <label>
            {t('auth.email')}
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label>
            {t('auth.password')}
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          {error && <p className="error-msg">{error}</p>}
          {resetMsg && <p className="success-msg">{resetMsg}</p>}
          <button className="btn btn-gold btn-block" disabled={busy}>
            {t('auth.login')}
          </button>
        </form>
        <div className="divider"><span>{t('auth.or')}</span></div>
        <button className="btn btn-google btn-block" onClick={handleGoogle} disabled={busy}>
          <GoogleIcon /> {t('auth.google')}
        </button>
        <button className="link-btn" onClick={handleReset}>
          {t('auth.forgotPassword')}
        </button>
        <p className="auth-switch">
          {t('auth.noAccount')} <Link to="/register">{t('nav.register')}</Link>
        </p>
      </div>
    </div>
  )
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.41 5.41 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  )
}

