import { useEffect, useState, useMemo, useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { getDoc, doc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import {
  fetchClanSettings,
  fetchPlayers,
  cycleRangeBack,
  shortNumber,
  progressPercent,
  progressLevel,
  progressTarget,
  progressTargetForPlayer,
  clanTotal,
  guardMatrix,
  guardLabel,
  isActivePlayer,
  GUARD_TARGET_KEYS,
  GUARD_TARGETS_SETTING_KEY,
  PROGRESS_FALLBACK_TARGET,
} from '../lib/chesttracker'
import type { ChestPlayer, ClanSettings } from '../lib/chesttracker'

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="gc-stat-card">
      <div className="gc-stat-label">{label}</div>
      <div className="gc-stat-value">{value}</div>
    </div>
  )
}

function ProgressCell({ pct, level }: { pct: number; level: 'danger' | 'warning' | 'success' }) {
  return (
    <div className="gc-progress-cell" title={`${Math.round(pct)}%`}>
      <div className="cs-progress gc-progress-bar">
        <div className={`cs-progress-bar cs-${level}`} style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
      <span className={`gc-mini-pct cs-${level}`}>{Math.round(pct)}%</span>
    </div>
  )
}

function PlayerRow({
  player,
  rank,
  settings,
  guardTargets,
}: {
  player: ChestPlayer
  rank: number
  settings: ClanSettings | null
  guardTargets: Record<string, number | string> | null
}) {
  const target = progressTargetForPlayer(settings, player, 'points', guardTargets)
  const pct = progressPercent(player, target, 'points')
  const level = progressLevel(pct, settings)
  return (
    <tr className="gc-player-row">
      <td className="gc-rank">{rank}</td>
      <td className="gc-name">{player.name}</td>
      <td className="gc-num">{shortNumber(player.points ?? 0)}</td>
      <td className="gc-num gc-col-chests">{shortNumber(player.chests ?? 0)}</td>
      <td className="gc-lvl gc-col-level">{guardLabel(player.guardsLevel)}</td>
      <td className="gc-progress">
        <ProgressCell pct={pct} level={level} />
      </td>
    </tr>
  )
}

export default function GameCenter() {
  const { t, i18n } = useTranslation()
  const [settings, setSettings] = useState<ClanSettings | null>(null)
  const [players, setPlayers] = useState<ChestPlayer[]>([])
  const [guardTargets, setGuardTargets] = useState<Record<string, number | string> | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  // Tablo sekmesi: Tüm Liste / Hedefi Tamamlamayanlar / Guard Matrisi
  const [tab, setTab] = useState<'all' | 'behind' | 'matrix'>('all')
  // Dönem seçici: Bu Hafta / Geçen Hafta
  const [period, setPeriod] = useState<'current' | 'last'>('current')
  const [periodLoading, setPeriodLoading] = useState(false)
  const [periodError, setPeriodError] = useState<string | null>(null)

  const shareCode = import.meta.env.VITE_CT_SHARE_CODE?.trim() || 'G4UE8JWYL4'

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        // Ayarları çek (cycleStartAt + scoring.days → dönem aralığı buradan hesaplanır);
        // oyuncu verisi, seçilen döneme göre aşağıdaki effect'te çekilir.
        const s = await fetchClanSettings(shareCode)
        // Guard seviye hedefleri (Firestore: settings/chesttracker)
        let gt: Record<string, number | string> | null = null
        try {
          const snap = await getDoc(doc(db, 'settings', 'chesttracker'))
          if (snap.exists()) {
            gt = (snap.data() as { guardTargets?: Record<string, number | string> }).guardTargets ?? null
          }
        } catch {
          /* okuma izni yok — klan genel hedefine düşer */
        }
        if (!cancelled) { setSettings(s); setGuardTargets(gt) }
      } catch (e: any) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [shareCode])

  // Seçilen döneme (Bu Hafta / Geçen Hafta) göre oyuncu verilerini çek
  useEffect(() => {
    if (!settings) return
    let cancelled = false
    setPeriodLoading(true)
    setPeriodError(null)
    const range = cycleRangeBack(settings, period === 'last' ? 1 : 0)
    fetchPlayers(shareCode, range.start, range.end)
      .then((p) => {
        if (!cancelled) setPlayers(p.filter(isActivePlayer))
      })
      .catch((e) => {
        if (!cancelled) setPeriodError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (!cancelled) setPeriodLoading(false)
      })
    return () => { cancelled = true }
  }, [settings, period, shareCode])

  const target = progressTarget(settings, 'points')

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

  const byPoints = useMemo(() => [...players].sort((a, b) => (b.points ?? 0) - (a.points ?? 0)), [players])
  /** Hedefini tamamlayamayanlar (hedefe ulaşanların tersi) */
  const behind = useMemo(
    () =>
      byPoints.filter((p) => {
        const targetP = progressTargetForPlayer(settings, p, 'points', guardTargets)
        return progressPercent(p, targetP, 'points') < 100
      }),
    [byPoints, settings, guardTargets],
  )

  /** Sıralama: başlık tıklamasına göre (varsayılan: puan, azalan) */
  const [sortKey, setSortKey] = useState<'points' | 'name' | 'chests' | 'level' | 'progress'>('points')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc')

  /** Bir oyuncunun ilerleme yüzdesi (sıralama ve kopyalama için ortak) */
  const pctOf = useCallback(
    (p: ChestPlayer) => {
      const targetP = progressTargetForPlayer(settings, p, 'points', guardTargets)
      return Math.round(progressPercent(p, targetP, 'points'))
    },
    [settings, guardTargets],
  )

  /** Başlığa tıklayınca sıralamayı değiştir (aynı sütunsa yönü çevir) */
  function handleSort(key: typeof sortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(key === 'name' ? 'asc' : 'desc')
    }
  }

  const sortValue = useCallback(
    (p: ChestPlayer): string | number => {
      switch (sortKey) {
        case 'name':
          return p.name.toLocaleLowerCase('tr')
        case 'chests':
          return p.chests ?? 0
        case 'level':
          return p.guardsLevel ?? 0
        case 'progress':
          return pctOf(p)
        default:
          return p.points ?? 0
      }
    },
    [sortKey, pctOf],
  )

  const visible = useMemo(() => {
    const base = tab === 'behind' ? behind : byPoints
    return [...base].sort((a, b) => {
      const va = sortValue(a)
      const vb = sortValue(b)
      const cmp =
        typeof va === 'string' || typeof vb === 'string'
          ? String(va).localeCompare(String(vb), 'tr')
          : va - vb
      return sortDir === 'asc' ? cmp : -cmp
    })
  }, [tab, behind, byPoints, sortKey, sortDir, sortValue])

  /** Görünür listeyi hafızaya kopyala (metin olarak, sıralanmış haliyle) */
  async function handleCopy() {
    const lines = visible.map((p, i) => `${i + 1}. ${p.name} — ${p.points ?? 0} puan (${pctOf(p)}%)`)
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* panoya erişilemedi */
    }
  }

  const totalPoints = clanTotal(byPoints, 'points')
  const totalChests = clanTotal(byPoints, 'chests')
  const memberCount = players.length
  /** G1…G9, T9 dağılımı */
  const guardRows = useMemo(() => guardMatrix(players), [players])

  /** Guard seviyesine özel puan hedefleri (bilgi tablosu) */
  const targetRows = useMemo(() => {
    const clanWide = progressTarget(settings, 'points')
    const counts = new Map<string, number>()
    for (const p of players) {
      const lvl = Number(p.guardsLevel)
      if (!Number.isFinite(lvl) || lvl <= 0) continue
      const key = lvl === 10 ? 'T9' : `G${lvl}`
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return GUARD_TARGET_KEYS.map((key) => {
      const raw = guardTargets?.[key] ?? (settings?.settings?.[GUARD_TARGETS_SETTING_KEY] as Record<string, unknown> | undefined)?.[key]
      const num = Number(raw)
      const custom = Number.isFinite(num) && num > 0
      return {
        key,
        target: custom ? num : clanWide > 0 ? clanWide : PROGRESS_FALLBACK_TARGET,
        custom,
        count: counts.get(key) ?? 0,
      }
    })
  }, [players, settings, guardTargets])

  if (loading) {
    return (
      <section className="page">
        <div className="gc-container">
          <div className="gc-loader">
            <div className="gc-loader-ring" />
            <p>{t('gameCenter.loading')}</p>
          </div>
        </div>
      </section>
    )
  }

  if (error) {
    return (
      <section className="page">
        <div className="gc-container">
          <div className="gc-error-box">
            <h2>{t('gameCenter.error')}</h2>
            <p>{error}</p>
            <p className="gc-error-note">{t('gameCenter.errorNote')}</p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="page">
      <div className="gc-container">
        <header className="gc-hero">
          <div className="gc-brand">
            <span className="gc-emblem" aria-hidden="true">⚔️</span>
            <h1 className="gc-title">{t('gameCenter.title')}</h1>
          </div>
          <p className="gc-tagline">{t('gameCenter.tagline')}</p>
        </header>

        {/* "Oyuna Giriş" bölümü kaldırıldı (kullanıcı talebi) */}


        <section className="gc-section">
          <h2 className="gc-section-h">{t('gameCenter.klanStats')}</h2>
          {/* Dönem seçici: Bu Hafta / Geçen Hafta */}
          <div className="gc-tabs gc-period-tabs">
            <button
              type="button"
              className={`gc-tab${period === 'current' ? ' active' : ''}`}
              onClick={() => setPeriod('current')}
            >
              {t('gameCenter.thisWeek')}
            </button>
            <button
              type="button"
              className={`gc-tab${period === 'last' ? ' active' : ''}`}
              onClick={() => setPeriod('last')}
            >
              {t('gameCenter.lastWeek')}
            </button>
          </div>
          {settings?.cycleStartAt && (
            <p className="gc-cycle-range">
              {t('gameCenter.chestCycle')}: {fmtUtc(cycleRangeBack(settings, period === 'last' ? 1 : 0).start)} –{' '}
              {fmtUtc(cycleRangeBack(settings, period === 'last' ? 1 : 0).end)} UTC
            </p>
          )}
          {settings?.lastScannedAt && (
            <p className="gc-last-scan">
              {t('chestStats.lastScan')}: {fmtUtc(settings.lastScannedAt)} UTC
            </p>
          )}
          <div className="gc-stat-row">
            <StatCard label={t('gameCenter.totalPoints')} value={shortNumber(totalPoints)} />
            <StatCard label={t('gameCenter.totalChests')} value={shortNumber(totalChests)} />
            <StatCard label={t('gameCenter.members')} value={memberCount} />
            <StatCard label={t('gameCenter.target')} value={`${shortNumber(target)} puan`} />
          </div>
          {/* En İyi 5 tablosu, "Klan Üyeleri" bölümündeki sekmede (haftalık veri) */}
        </section>


        {/* "Oyun Etkinlikleri" bölümü kaldırıldı (kullanıcı talebi) */}


        <section className="gc-section">
          <h2 className="gc-section-h">{t('gameCenter.oyuncular')}</h2>
          <div className="gc-tabs">
            <button
              type="button"
              className={`gc-tab${tab === 'all' ? ' active' : ''}`}
              onClick={() => setTab('all')}
            >
              {t('gameCenter.tabAll')} ({byPoints.length})
            </button>
            <button
              type="button"
              className={`gc-tab gc-tab-behind${tab === 'behind' ? ' active' : ''}`}
              onClick={() => setTab('behind')}
            >
              {t('gameCenter.tabBehind')} ({behind.length})
            </button>
            <button
              type="button"
              className={`gc-tab${tab === 'matrix' ? ' active' : ''}`}
              onClick={() => setTab('matrix')}
            >
              {t('gameCenter.tabMatrix')}
            </button>
          </div>

          {periodError ? (
            <p className="gc-empty">{periodError}</p>
          ) : periodLoading ? (
            <div className="gc-loader gc-period-loader">
              <div className="gc-loader-ring" />
              <p>{t('gameCenter.loading')}</p>
            </div>
          ) : tab === 'matrix' ? (
            <>
              <p className="gc-cycle-range">{t('gameCenter.guardMatrixHint')}</p>
              <div className="gc-table-wrap gc-table-full">
                <table className="gc-table gc-guard-table">
                  <thead>
                    <tr>
                      <th className="gc-col-level">{t('gameCenter.level')}</th>
                      <th className="gc-col-chests">{t('gameCenter.guardCount')}</th>
                      <th>{t('gameCenter.guardMembers')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {guardRows.map((row) => (
                      <tr key={row.key} className={`gc-player-row gc-guard-row${row.count ? '' : ' is-empty'}`}>
                        <td className="gc-lvl">{row.key}</td>
                        <td className="gc-num">{row.count}</td>
                        <td className="gc-guard-names">
                          {row.count ? row.members.join(', ') : '—'}
                        </td>
                      </tr>
                    ))}
                    <tr className="gc-player-row gc-guard-total">
                      <td className="gc-lvl">{t('gameCenter.guardTotal')}</td>
                      <td className="gc-num">{guardRows.reduce((s, r) => s + r.count, 0)}</td>
                      <td className="gc-guard-names" />
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          ) : tab === 'behind' && behind.length === 0 ? (
            <p className="gc-empty">{t('gameCenter.allDone')}</p>
          ) : players.length === 0 ? (
            <p className="gc-empty">{t('gameCenter.noPlayers')}</p>
          ) : (
            <>
              <div className="gc-table-actions">
                <button type="button" className="btn btn-ghost gc-copy-btn" onClick={handleCopy}>
                  {copied ? `✓ ${t('gameCenter.copied')}` : `📋 ${t('gameCenter.copy')}`}
                </button>
              </div>
              <div className="gc-table-wrap gc-table-full">
              <table className="gc-table">
                <thead>
                  <tr>
                    <th className="gc-col-rank">#</th>
                    <th
                      className={`gc-sortable${sortKey === 'points' ? ' sorted' : ''}`}
                      onClick={() => handleSort('points')}
                    >
                      {t('gameCenter.points')}
                      <span className="gc-sort-arrow">{sortKey === 'points' ? (sortDir === 'asc' ? '▲' : '▼') : ''}</span>
                    </th>
                    <th
                      className={`gc-sortable${sortKey === 'name' ? ' sorted' : ''}`}
                      onClick={() => handleSort('name')}
                    >
                      {t('gameCenter.player')}
                      <span className="gc-sort-arrow">{sortKey === 'name' ? (sortDir === 'asc' ? '▲' : '▼') : ''}</span>
                    </th>
                    <th className="gc-col-chests">
                      <span
                        className={`gc-sortable${sortKey === 'chests' ? ' sorted' : ''}`}
                        onClick={() => handleSort('chests')}
                      >
                        {t('gameCenter.chests')}
                        <span className="gc-sort-arrow">{sortKey === 'chests' ? (sortDir === 'asc' ? '▲' : '▼') : ''}</span>
                      </span>
                    </th>
                    <th className="gc-col-level">
                      <span
                        className={`gc-sortable${sortKey === 'level' ? ' sorted' : ''}`}
                        onClick={() => handleSort('level')}
                      >
                        {t('gameCenter.level')}
                        <span className="gc-sort-arrow">{sortKey === 'level' ? (sortDir === 'asc' ? '▲' : '▼') : ''}</span>
                      </span>
                    </th>
                    <th className="gc-col-progress">
                      <span
                        className={`gc-sortable${sortKey === 'progress' ? ' sorted' : ''}`}
                        onClick={() => handleSort('progress')}
                      >
                        {t('gameCenter.progress')}
                        <span className="gc-sort-arrow">{sortKey === 'progress' ? (sortDir === 'asc' ? '▲' : '▼') : ''}</span>
                      </span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((p, i) => (
                    <PlayerRow key={p.name} player={p} rank={i + 1} settings={settings} guardTargets={guardTargets} />
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </section>

        {/* Guard seviyesine özel puan hedefleri (bilgi tablosu) */}
        <section className="gc-section">
          <h2 className="gc-section-h">🎯 {t('gameCenter.targetsTitle')}</h2>
          <p className="gc-cycle-range">{t('gameCenter.targetsHint')}</p>
          <div className="gc-table-wrap gc-targets-wrap">
            <table className="gc-table gc-targets-table">
              <thead>
                <tr>
                  <th className="gc-col-level">{t('gameCenter.level')}</th>
                  <th>{t('gameCenter.target')}</th>
                  <th>{t('gameCenter.targetsCount')}</th>
                  <th className="gc-targets-source-col">{t('gameCenter.targetsSource')}</th>
                </tr>
              </thead>
              <tbody>
                {targetRows.map((row) => (
                  <tr key={row.key} className={`gc-player-row${row.count ? '' : ' is-empty'}`}>
                    <td className="gc-lvl">{row.key}</td>
                    <td className="gc-num">{shortNumber(row.target)}</td>
                    <td className="gc-num">{row.count}</td>
                    <td className="gc-targets-source">
                      <span className={`gc-targets-badge${row.custom ? ' custom' : ''}`}>
                        {row.custom ? t('gameCenter.targetsCustom') : t('gameCenter.targetsClanWide')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* "Oyun Hakkına" ve "Oyun Güncellemeleri" bölümleri kaldırıldı (kullanıcı talebi) */}
      </div>
    </section>
  )
}
