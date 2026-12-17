import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { collection, getDocs, getDoc, doc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import {
  DEFAULT_SHARE_CODE,
  extractShareCode,
  fetchClanSettings,
  fetchPlayers,
  cycleRange,
  findPlayer,
  categoryBreakdown,
  rankOf,
  clanTotal,
  suggestPlayers,
  progressTargetForPlayer,
  progressPercent,
  progressLevel,
  shortNumber,
  type ChestPlayer,
  type ClanSettings,
} from '../lib/chesttracker'

export const OPEN_CHEST_STATS_EVENT = 'par:open-chest-stats'

/** Herhangi bir yerden sandık verileri penceresini açar */
export function openChestStats() {
  window.dispatchEvent(new CustomEvent(OPEN_CHEST_STATS_EVENT))
}

/** Sandık verileri paylaşım kodunu çözer: önce Yönetim'deki ayar, sonra linkler, sonra sabit */
async function resolveShareCode(): Promise<string> {
  // 1) Yönetim sayfasından ayarlanan link (settings/chesttracker)
  try {
    const snap = await getDoc(doc(db, 'settings', 'chesttracker'))
    if (snap.exists()) {
      const code = extractShareCode(String((snap.data() as { url?: string }).url ?? ''))
      if (code) return code
    }
  } catch {
    /* okuma izni/oyk yok — sıradaki kaynağa düş */
  }
  // 2) Hızlı Erişim'deki ChestTracker linki
  try {
    const snap = await getDocs(collection(db, 'links'))
    for (const d of snap.docs) {
      const code = extractShareCode(String((d.data() as { url?: string }).url ?? ''))
      if (code) return code
    }
  } catch {
    /* izin/bağlantı sorunu: varsayılan koda düş */
  }
  return DEFAULT_SHARE_CODE
}

export default function ChestStatsModal() {
  const { t, i18n } = useTranslation()
  const { profile } = useAuth()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [player, setPlayer] = useState<ChestPlayer | null>(null)
  const [players, setPlayers] = useState<ChestPlayer[]>([])
  const [clan, setClan] = useState<ClanSettings | null>(null)
  const [guardTargets, setGuardTargets] = useState<Record<string, number | string> | null>(null)
  const [code, setCode] = useState(DEFAULT_SHARE_CODE)
  const [query, setQuery] = useState('')

  // Butonlardan gelen açma isteği
  useEffect(() => {
    function onOpen() {
      if (profile?.displayName) setQuery(profile.displayName)
      setOpen(true)
    }
    window.addEventListener(OPEN_CHEST_STATS_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_CHEST_STATS_EVENT, onOpen)
  }, [profile?.displayName])

  // Açıldığında veriyi yükle
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    setError('')
    ;(async () => {
      try {
        const shareCode = await resolveShareCode()
        if (cancelled) return
        setCode(shareCode)
        // 1) Ayarlar → mevcut döngü aralığını hesapla (cycleStartAt + scoring.days)
        const settings = await fetchClanSettings(shareCode).catch(() => null)
        if (cancelled) return
        setClan(settings)
        // Guard seviye hedefleri (Firestore: settings/chesttracker)
        try {
          const snap = await getDoc(doc(db, 'settings', 'chesttracker'))
          if (snap.exists()) {
            setGuardTargets((snap.data() as { guardTargets?: Record<string, number | string> }).guardTargets ?? null)
          } else {
            setGuardTargets(null)
          }
        } catch {
          setGuardTargets(null)
        }
        // 2) start/end VERİLMEZSE API tüm zamanların toplamını döner —
        //    bu yüzden yalnızca mevcut döngü aralığıyla çekiyoruz
        const range = cycleRange(settings)
        const list = await fetchPlayers(shareCode, range.start, range.end)
        if (cancelled) return
        setPlayers(list)
        const mine = findPlayer(list, [profile?.displayName ?? ''])
        setPlayer(mine)
      } catch {
        if (!cancelled) setError(t('chestStats.error'))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [open, profile?.displayName, t])

  useEffect(() => {
    function onEsc(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    if (open) document.addEventListener('keydown', onEsc)
    return () => document.removeEventListener('keydown', onEsc)
  }, [open])

  if (!open) return null

  const metric = (clan?.settings?.general?.scoring?.metric ?? 'points') as 'points' | 'chests'
  const target = progressTargetForPlayer(clan, player, metric, guardTargets)
  const cycle = clan ? cycleRange(clan) : null
  /** Döngü tarihlerini ChestTracker'daki gibi UTC göster */
  const fmtUtc = (v: string) =>
    new Date(v).toLocaleString(i18n.language, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'UTC',
      hour12: false,
    })
  const pct = player ? progressPercent(player, target, metric) : 0
  const level = progressLevel(pct, clan)
  const suggestions = !player && !loading ? suggestPlayers(players, query) : []
  const externalUrl = `https://chesttracker.com/counts/${code}`

  return createPortal(
    <div className="modal-backdrop" onClick={() => setOpen(false)}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <h2>🏆 {t('chestStats.title')}</h2>
          <button className="modal-close" onClick={() => setOpen(false)} aria-label={t('common.close')}>
            ✕
          </button>
        </div>

        <div className="modal-body">
          {loading && <p className="empty-msg">{t('common.loading')}</p>}

          {!loading && error && <p className="empty-msg">{error}</p>}

          {!loading && !error && player && (
            <>
              <div className="cs-player">
                <div>
                  <h3>{player.name}</h3>
                  <span className="cs-muted">
                    {clan?.name ? `${clan.name} • ` : ''}
                    {player.guardsLevel ? `G${player.guardsLevel === 10 ? 'T9' : player.guardsLevel} • ` : ''}
                    {t('chestStats.rank')} #{rankOf(players, player, metric)}/{players.length}
                  </span>
                </div>
                <div className="cs-pct">
                  {t('chestStats.share')}{' '}
                  {clanTotal(players, metric) > 0
                    ? (
                        (Number((player[metric] as number | undefined) ?? 0) / clanTotal(players, metric)) *
                        100
                      ).toFixed(1)
                    : '0'}
                  %
                </div>
              </div>

              <div className="cs-stats">
                <div className="cs-stat">
                  <span className="cs-stat-value">{Number(player.points ?? 0).toLocaleString(i18n.language)}</span>
                  <span className="cs-stat-label">{t('chestStats.points')}</span>
                </div>
                <div className="cs-stat">
                  <span className="cs-stat-value">{Number(player.chests ?? 0).toLocaleString(i18n.language)}</span>
                  <span className="cs-stat-label">{t('chestStats.chests')}</span>
                </div>
                <div className="cs-stat">
                  <span className="cs-stat-value">{players.length}</span>
                  <span className="cs-stat-label">{t('chestStats.members')}</span>
                </div>
              </div>

              {/* progress.percent — hedefe göre tamamlanma */}
              <div className="cs-progress-block">
                <div className="cs-progress-head">
                  <span className={`cs-progress-pct cs-${level}`}>{pct}%</span>
                  <span className="cs-muted">
                    {t('chestStats.target')}: {shortNumber(target)} {t(`chestStats.metric_${metric}`)} ·{' '}
                    {shortNumber(Number((player[metric] as number | undefined) ?? 0))}
                  </span>
                </div>
                <div
                  className="cs-progress"
                  role="progressbar"
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                >
                  <div className={`cs-progress-bar cs-${level}`} style={{ width: `${pct}%` }} />
                </div>
              </div>

              {categoryBreakdown(player).length > 0 && (
                <table className="cs-table">
                  <thead>
                    <tr>
                      <th>{t('chestStats.category')}</th>
                      <th className="cs-num">{t('chestStats.chests')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {categoryBreakdown(player).map((c) => (
                      <tr key={c.key}>
                        <td>{t(`chestStats.categories.${c.key}`, { defaultValue: c.key })}</td>
                        <td className="cs-num">{c.chests.toLocaleString(i18n.language)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          )}

          {!loading && !error && !player && (
            <>
              <p className="empty-msg">{t('chestStats.notFound', { name: profile?.displayName ?? '' })}</p>
              <p className="cs-muted cs-hint">{t('chestStats.notFoundHint')}</p>
              {suggestions.length > 0 && (
                <>
                  <p className="cs-muted">{t('chestStats.suggestions')}</p>
                  <ul className="cs-suggest">
                    {suggestions.map((p) => (
                      <li key={p.name}>
                        <button className="link-btn" onClick={() => setPlayer(p)}>
                          {p.name}
                        </button>
                        <span className="cs-num">{Number(p.points ?? 0).toLocaleString(i18n.language)}</span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <label className="cs-search">
                {t('chestStats.searchLabel')}
                <input
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    const found = findPlayer(players, [e.target.value])
                    if (found) setPlayer(found)
                  }}
                  placeholder={t('chestStats.searchPlaceholder')}
                />
              </label>
            </>
          )}
        </div>

        <div className="modal-foot">
          {cycle && clan?.cycleStartAt && (
            <span className="cs-muted">
              {t('chestStats.cycle')}: {fmtUtc(cycle.start)} – {fmtUtc(cycle.end)} UTC
            </span>
          )}
          {clan?.lastScannedAt && (
            <span className="cs-muted">
              {t('chestStats.lastScan')}: {new Date(clan.lastScannedAt).toLocaleString(i18n.language)}
            </span>
          )}
          <a className="btn btn-ghost btn-small" href={externalUrl} target="_blank" rel="noopener noreferrer">
            {t('chestStats.openChestTracker')} ↗
          </a>
        </div>
      </div>
    </div>,
    document.body,
  )
}
