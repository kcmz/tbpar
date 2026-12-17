import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { collection, query, where, orderBy, limit, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import AnnouncementCard from '../components/AnnouncementCard'
import UnseenAnnouncementsPopup from '../components/UnseenAnnouncementsPopup'
import { openChestStats } from '../components/ChestStatsModal'
import type { Announcement, QuickLink, ChatMessage } from '../types'
import { useUnseenChatCount } from '../hooks/useUnseenChatCount'
import { useUnseenAnnouncementCount } from '../hooks/useUnseenAnnouncementCount'
import { useEvents, nearestEvent, formatRemaining, type EventSchedule } from '../hooks/useEvents'

// Tek bir kategori hücresi: "Şimdiki" (devam eden) + "Sıradaki" (en yakın başlangıç)
function EventInfo({
  catKey,
  icon,
  now,
  schedule,
}: {
  catKey: string
  icon: string
  now: number
  schedule: EventSchedule | null
}) {
  const { t } = useTranslation()
  const cat = schedule?.categories.find((c) => c.key === catKey) ?? null
  const current = cat?.current ?? null
  const curEnd = current ? cat?.items.find((i) => i.name === current)?.nextStart ?? 0 : 0
  const nextItem = cat
    ? cat.items
        .filter((i) => i.nextStart > now && i.name !== current)
        .sort((a, b) => a.nextStart - b.nextStart)[0] ?? null
    : null
  const dayShort = t('events.dayShort')

  return (
    <div className="he-info">
      <div className="he-head">
        <span className="he-ico">{icon}</span>
        <span className="he-title">{t(`events.cat.${catKey}`)}</span>
        {current && curEnd > now && <span className="he-live">●</span>}
      </div>
      <div className="he-row">
        <span className="he-tag he-tag-now">{t('events.now')}</span>
        <span className="he-val">
          {current ?? '—'}
          {current && curEnd > now && (
            <b className="he-badge">{formatRemaining(curEnd - now, dayShort)}</b>
          )}
        </span>
      </div>
      <div className="he-row">
        <span className="he-tag he-tag-next">{t('events.next')}</span>
        <span className="he-val">
          {nextItem ? (
            <>
              {nextItem.name}
              <b className="he-badge he-badge-next">
                {formatRemaining(nextItem.nextStart - now, dayShort)}
              </b>
            </>
          ) : (
            '—'
          )}
        </span>
      </div>
    </div>
  )
}



export default function Home() {
  const { t, i18n } = useTranslation()
  const { profile } = useAuth()
  const unseenChat = useUnseenChatCount()
  const unseenAnn = useUnseenAnnouncementCount()
  const { schedule, loading: eventsLoading } = useEvents()
  const [now, setNow] = useState(Date.now())

  // En yakın etkinlik için canlıgeri sayım (sn)
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const next = useMemo(() => nearestEvent(schedule), [schedule])

  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [showPopup, setShowPopup] = useState(false)


  const [links, setLinks] = useState<QuickLink[]>([])
  const [mentions, setMentions] = useState<ChatMessage[]>([])

  // Sohbette @bahsedilen ve henüz görülmemiş mesajlar
  useEffect(() => {
    if (!profile) return
    const q = query(collection(db, 'messages'), where('mentions', 'array-contains', profile.uid))
    return onSnapshot(
      q,
      (snap) => {
        const seen = profile.chatSeenAt ?? 0
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .filter((m) => (m.createdAt ?? 0) > seen)
          .sort((a, b) => b.createdAt - a.createdAt)
          .slice(0, 5)
        setMentions(list)
      },
      () => setMentions([]),
    )
  }, [profile?.uid, profile?.chatSeenAt])

  useEffect(() => {
    // Ana sayfada yalnızca SON 24 SAATİN duyuruları; eski duyurular Duyurular sayfasında
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000
    // pinned alanı olmayan (konsoldan eklenen) duyurular da görünsün diye
    // yalnızca createdAt ile sorgulanır, sabitleme istemci tarafında sıralanır
    const q = query(
      collection(db, 'announcements'),
      where('createdAt', '>', dayAgo),
      orderBy('createdAt', 'desc'),
      limit(3),
    )
    const unsubA = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => {
        const data = d.data() as Omit<Announcement, 'id'>
        return { id: d.id, ...data, pinned: data.pinned ?? false }
      })
      list.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt)
      setAnnouncements(list)
      // Sayfa yüklendiğinde henüz görülmemiş duyurular varsa popup aç
      if (profile && !showPopup) {
        const unseen = list.filter((a) => (a.createdAt ?? 0) > (profile.announcementsSeenAt ?? 0))
        if (unseen.length > 0) {
          setTimeout(() => setShowPopup(true), 600) // kısa gecikme ile animasyon
        }
      }
    })
    const qL = query(collection(db, 'links'), orderBy('createdAt', 'asc'), limit(8))
    const unsubL = onSnapshot(qL, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<QuickLink, 'id'>) }))
      // Hızlı Erişim'deki sıralama ana sayfada da geçerli
      list.sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt))
      setLinks(list)
    })
    return () => {
      unsubA()
      unsubL()
    }
  }, [])

  return (
    <div className="page">
      {/* Hızlı buton satırı (hoşgeldin kartının yerine) + altında en yakın etkinlik */}
      <section className="section home-quick-section">
        <div className="home-quick-row">
          <button className="home-quick-btn" onClick={openChestStats} title={t('chestStats.hint')}>
            <span className="home-quick-ico">🏆</span>
            <span className="home-quick-label">{t('chestStats.myStats')}</span>
            {unseenChat > 0 && (
              <span className="badge-count">{unseenChat > 50 ? '50+' : unseenChat}</span>
            )}
          </button>
          <Link to="/chat" className="home-quick-btn">
            <span className="home-quick-ico">💬</span>
            <span className="home-quick-label">{t('nav.chat')}</span>
            {unseenChat > 0 && (
              <span className="badge-count">{unseenChat > 50 ? '50+' : unseenChat}</span>
            )}
          </Link>
          <Link to="/announcements" className="home-quick-btn">
            <span className="home-quick-ico">📢</span>
            <span className="home-quick-label">{t('nav.announcements')}</span>
            {unseenAnn > 0 && (
              <span className="badge-count">{unseenAnn > 50 ? '50+' : unseenAnn}</span>
            )}
          </Link>
          <Link to="/proofs" className="home-quick-btn">
            <span className="home-quick-ico">📸</span>
            <span className="home-quick-label">{t('nav.proofs')}</span>
          </Link>
          <Link to="/calc" className="home-quick-btn">
            <span className="home-quick-ico">🧮</span>
            <span className="home-quick-label">{t('nav.calc')}</span>
          </Link>
          <Link to="/profile" className="home-quick-btn">
            <span className="home-quick-ico">👤</span>
            <span className="home-quick-label">{t('nav.profile')}</span>
          </Link>
          <Link to="/game-central" className="home-quick-btn">
            <span className="home-quick-ico">🏰</span>
            <span className="home-quick-label">{t('gameCenter.title')}</span>
          </Link>
        </div>
        {/* Etkinlik kartı — 3 sütun × 2 satır: Aylık | (2 Haftalık + Haftalık) | Mini / Summons */}
        <Link to="/events" className="home-events card" title={t('events.title')}>
          <div className="he-grid">
            <div className="he-cell he-a">
              <EventInfo catKey="monthly" icon="🏆" now={now} schedule={schedule} />
            </div>
            <div className="he-cell he-b">
              <EventInfo catKey="biweekly" icon="⚔️" now={now} schedule={schedule} />
              <div className="he-sep" />
              <EventInfo catKey="weekly" icon="📅" now={now} schedule={schedule} />
            </div>
            <div className="he-cell he-c">
              <EventInfo catKey="mini" icon="🎯" now={now} schedule={schedule} />
            </div>
            <div className="he-cell he-d">
              <EventInfo catKey="summon" icon="📣" now={now} schedule={schedule} />
            </div>
          </div>
          <div className="home-events-foot">
            <span className="he-foot-label">🏆 {t('events.nearest')}:</span>
            {next ? (
              <>
                <b className="he-foot-name">{next.name}</b>
                <b className="he-badge he-badge-next">
                  {formatRemaining(next.nextStart - now, t('events.dayShort'))}
                </b>
              </>
            ) : (
              <span className="he-foot-name">
                {eventsLoading ? t('events.loading') : t('events.empty')}
              </span>
            )}
            <span className="he-foot-arrow">→</span>
          </div>
        </Link>
      </section>

      {mentions.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2>🔔 {t('chat.mentionsTitle')}</h2>
            <Link to="/chat" className="link-btn">
              {t('chat.openChat')} →
            </Link>
          </div>
          <div className="mention-cards">
            {mentions.map((m) => (
              <Link to="/chat" key={m.id} className="card mention-card">
                <div className="mention-card-head">
                  <span className="mention-card-author">{m.authorName}</span>
                  <span className="uc-date">
                    {new Date(m.createdAt).toLocaleString(i18n.language, {
                      day: 'numeric',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
                <p className="mention-card-text">{m.text}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2>{t('home.latestAnnouncements')}</h2>
          <Link to="/announcements" className="link-btn">
            {t('home.viewAll')} →
          </Link>
        </div>
        {announcements.length === 0 ? (
          <p className="empty-msg">
            {t('home.noRecentAnnouncements')}{' '}
            <Link to="/announcements" className="link-btn">
              {t('home.olderAnnouncements')} →
            </Link>
          </p>
        ) : (
          <div className="home-announcement-row">
            {announcements.map((a) => (
              <AnnouncementCard key={a.id} item={a} />
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>{t('home.quickLinks')}</h2>
          <Link to="/links" className="link-btn">
            {t('home.viewAll')} →
          </Link>
        </div>
        {links.length === 0 ? (
          <p className="empty-msg">{t('home.noLinks')}</p>
        ) : (
          <div className="link-grid">
            {links.map((l) => (
              <a key={l.id} href={l.url} target="_blank" rel="noopener noreferrer" className="card quick-link">
                <h3>{l.title}</h3>
                {l.description && <p>{l.description}</p>}
                <span className="quick-link-url">{l.url}</span>
              </a>
            ))}
          </div>
        )}
      </section>
      {showPopup && profile && (
        <UnseenAnnouncementsPopup
          items={announcements.filter((a) => (a.createdAt ?? 0) > (profile.announcementsSeenAt ?? 0))}
          onClose={() => setShowPopup(false)}
          uid={profile.uid}
        />
      )}
    </div>
  )
}

