import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import NotificationBell from './NotificationBell'
import PendingBadge from './PendingBadge'
import ChestStatsModal, { openChestStats } from './ChestStatsModal'
import { useUnseenChatCount } from '../hooks/useUnseenChatCount'
import { useUnseenAnnouncementCount } from '../hooks/useUnseenAnnouncementCount'
import { useBrand } from '../contexts/BrandContext'

export default function Header() {
  const { t } = useTranslation()
  const { fbUser, profile, isManager, logout } = useAuth()
  const { brand } = useBrand()
  const navigate = useNavigate()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const openTimeRef = useRef(0)

  const isActive = !!fbUser && profile?.status === 'active'
  const unseenChat = useUnseenChatCount()
  const unseenAnn = useUnseenAnnouncementCount()

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    if (!menuOpen) return
    function onDocClick(e: MouseEvent) {
      const target = e.target as Node
      if (toggleRef.current?.contains(target)) return
      if (Date.now() - openTimeRef.current < 250) return
      const el = target as HTMLElement
      if (typeof el.closest === 'function' && el.closest('.lang-switcher')) return
      setMenuOpen(false)
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [menuOpen])

  function toggleMenu() {
    setMenuOpen((o) => {
      if (!o) openTimeRef.current = Date.now()
      return !o
    })
  }

  async function handleLogout() {
    await logout()
    setMenuOpen(false)
    navigate('/login')
  }

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link to="/" className="brand">
          <img src={brand.assets.logo} alt={brand.name} className="brand-logo" />
          <div className="brand-text">
            <span className="brand-name">{brand.name}</span>
            <span className="brand-full">{brand.full}</span>
            <span className="brand-sub">{brand.kingdom}</span>
            {isActive && profile?.displayName && (
              <span className="brand-user mobile-only">({profile.displayName})</span>
            )}
          </div>
        </Link>

        <div className="header-right">
          {isActive && <PendingBadge />}
          {isActive && (
            <button
              className="chest-stats-icon"
              onClick={openChestStats}
              title={t('chestStats.myStats')}
            >
              🏆
            </button>
          )}
          {isActive && (
            <div className="quick-links">
              <Link to="/game-central" title={t('gameCenter.title')}>🏰</Link>
              <Link to="/announcements" title={t('nav.announcements')} className="chat-icon-link">📢{unseenAnn > 0 && (<span className="badge-count badge-count-inline">{unseenAnn > 50 ? '50+' : unseenAnn}</span>)}</Link>
              <Link to="/events" title={t('nav.events')}>🗓️</Link>
              <Link to="/proofs" title={t('nav.proofs')}>📸</Link>
              <Link to="/calc" title={t('nav.calc')}>🧮</Link>
              <Link to="/chat" title={t('nav.chat')} className="chat-icon-link">💬{unseenChat > 0 && (<span className="badge-count badge-count-inline">{unseenChat > 50 ? '50+' : unseenChat}</span>)}</Link>
            </div>
          )}
          {isActive && <NotificationBell />}
          {fbUser && (
            <div className="user-chip"><span className="user-name">{profile?.displayName ?? ''}</span></div>
          )}
          {!fbUser && (
            <div className="user-chip">
              <Link className="btn btn-ghost" to="/login">{t('nav.login')}</Link>
              <Link className="btn btn-gold" to="/register">{t('nav.register')}</Link>
            </div>
          )}
          <button ref={toggleRef} className="nav-toggle" aria-label="Menu" aria-expanded={menuOpen} onClick={toggleMenu}>{menuOpen ? '✕' : '☰'}</button>
        </div>
      </div>

      {menuOpen && (
        <nav className="mobile-menu">
          {isActive && (
            <>
              <NavLink to="/" end>🏠 {t('nav.home')}</NavLink>
              <NavLink to="/announcements" className="chat-icon-link">📢 {t('nav.announcements')}{unseenAnn > 0 && (<span className="badge-count badge-count-inline">{unseenAnn > 50 ? '50+' : unseenAnn}</span>)}</NavLink>
              <NavLink to="/chat" className="chat-icon-link">💬 {t('nav.chat')}{unseenChat > 0 && (<span className="badge-count badge-count-inline">{unseenChat > 50 ? '50+' : unseenChat}</span>)}</NavLink>
              <NavLink to="/proofs">📸 {t('nav.proofs')}</NavLink>
              <NavLink to="/links">🔗 {t('nav.links')}</NavLink>
              <NavLink to="/events">🗓️ {t('nav.events')}</NavLink>
              <NavLink to="/members">🛡️ {t('nav.members')}</NavLink>
              <NavLink to="/profile">👤 {t('nav.profile')}</NavLink>
              {isManager && <NavLink to="/admin">🛡️ {t('nav.admin')}</NavLink>}
              {isManager && <NavLink to="/settings">⚙️ {t('nav.settings')}</NavLink>}
              <button className="mobile-chest-stats" onClick={() => { setMenuOpen(false); openChestStats() }}>🏆 {t('chestStats.myStats')}</button>
            </>
          )}
          {!fbUser && (
            <>
              <NavLink to="/login">🔑 {t('nav.login')}</NavLink>
              <NavLink to="/register">✨ {t('nav.register')}</NavLink>
            </>
          )}
          {fbUser && (
            <button className="mobile-logout" onClick={handleLogout}>🚪 {t('nav.logout')}</button>
          )}
        </nav>
      )}

      <ChestStatsModal />
    </header>
  )
}
