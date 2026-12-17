import { Routes, Route, Navigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import Header from './components/Header'
import Login from './pages/Login'
import Register from './pages/Register'
import Pending from './pages/Pending'
import Home from './pages/Home'
import Announcements from './pages/Announcements'
import Links from './pages/Links'
import GameCentral from './pages/GameCenter'
import Members from './pages/Members'
import Admin from './pages/Admin'
import Settings from './pages/Settings'
import Chat from './pages/Chat'
import Events from './pages/Events'
import Calc from './pages/Calc'
import Proofs from './pages/Proofs'
import ProofEvent from './pages/ProofEvent'
import ProfileSetup from './pages/ProfileSetup'
import Profile from './pages/Profile'
import LangPicker from './components/LangPicker'
import { useAuth } from './contexts/AuthContext'
import { useState, type ReactNode } from 'react'
import { BRAND } from './brand'

// Giriş yapmış ve onaylanmış kullanıcı ister; aksi halde yönlendirir
function RequireActive({ children }: { children: ReactNode }) {
  const { fbUser, profile, loading } = useAuth()
  const { t } = useTranslation()

  if (loading) return <div className="page-loading">{t('common.loading')}</div>
  if (!fbUser) return <Navigate to="/login" replace />
  if (profile?.status !== 'active') return <Navigate to="/pending" replace />
  return <>{children}</>
}

export default function App() {
  const { fbUser, profile, loading } = useAuth()
  const { t } = useTranslation()
  // Hiç dil seçilmemişse (yeni kullanıcı) ilk açılışta dil seçimi ekranı gelir
  const [langChosen, setLangChosen] = useState(() => !!localStorage.getItem('par-lang'))

  if (loading) return <div className="page-loading">{t('common.loading')}</div>
  if (!langChosen) return <LangPicker onPick={() => setLangChosen(true)} />

  // Google ile gelip henüz oyuncu adı belirlememiş kullanıcı önce adını girer
  if (fbUser && profile?.needsName) {
    return (
      <div className="app-shell">
        <Header />
        <main className="main-simple">
          <ProfileSetup />
        </main>
      </div>
    )
  }

  // Aktif kullanıcı olmayanlar (giriş yapmamış / bekleyen) sade düzen görür
  const simpleLayout = !fbUser || profile?.status !== 'active'

  return (
    <div className="app-shell">
      <Header />
      <main className={simpleLayout ? 'main-simple' : 'main-content'}>
        <Routes>
          <Route path="/login" element={fbUser ? <Navigate to="/" replace /> : <Login />} />
          <Route path="/register" element={fbUser ? <Navigate to="/" replace /> : <Register />} />
          <Route path="/pending" element={fbUser ? <Pending /> : <Navigate to="/login" replace />} />
          <Route
            path="/"
            element={
              <RequireActive>
                <Home />
              </RequireActive>
            }
          />
          <Route
            path="/announcements"
            element={
              <RequireActive>
                <Announcements />
              </RequireActive>
            }
          />
          <Route
            path="/links"
            element={
              <RequireActive>
                <Links />
              </RequireActive>
            }
          />
          <Route
            path="/members"
            element={
              <RequireActive>
                <Members />
              </RequireActive>
            }
          />
          <Route
            path="/chat"
            element={
              <RequireActive>
                <Chat />
              </RequireActive>
            }
          />
          <Route
            path="/events"
            element={
              <RequireActive>
                <Events />
              </RequireActive>
            }
          />
          <Route
            path="/calc"
            element={
              <RequireActive>
                <Calc />
              </RequireActive>
            }
          />
          <Route path="/profile" element={fbUser ? <Profile /> : <Navigate to="/login" replace />} />
          <Route
            path="/admin"
            element={
              <RequireActive>
                <Admin />
              </RequireActive>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireActive>
                <Settings />
              </RequireActive>
            }
          />
          <Route
            path="/game-central"
            element={
              <RequireActive>
                <GameCentral />
              </RequireActive>
            }
          />
          <Route
            path="/proofs"
            element={
              <RequireActive>
                <Proofs />
              </RequireActive>
            }
          />
          <Route
            path="/proofs/:id"
            element={
              <RequireActive>
                <ProofEvent />
              </RequireActive>
            }
          />
          <Route path="*"

          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer className="site-footer">
        <span>{BRAND.name} — {t('clanFull')} · {t('kingdom')} · Total Battle</span>
      </footer>
    </div>
  )
}
