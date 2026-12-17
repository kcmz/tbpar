import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { guardLabel, shortNumber } from '../lib/chesttracker'
import type { RosterMember } from '../hooks/useClanRoster'

interface ExtraColumn {
  header: string
  render: (m: RosterMember) => ReactNode
}

/**
 * Birleşik klan kadrosu tablosu:
 * ChestTracker oyuncuları + site üyeliği durumu.
 * Members ve Photos sayfalarında ortak kullanılır.
 * Mobilde (<=720px) satırlar CSS ile kart görünümüne dönüşür (data-label etiketleriyle).
 */
export default function RosterTable({
  roster,
  extra = [],
}: {
  roster: RosterMember[]
  extra?: ExtraColumn[]
}) {
  const { t } = useTranslation()

  if (roster.length === 0) {
    return <p className="empty-msg">{t('members.empty')}</p>
  }

  return (
    <div className="table-wrap roster-table-wrap">
      <table className="table roster-table">
        <thead>
          <tr>
            <th className="roster-rank">#</th>
            <th>{t('members.name')}</th>
            <th className="roster-lvl">{t('gameCenter.level')}</th>
            <th className="roster-num">{t('gameCenter.points')}</th>
            <th className="roster-num">{t('gameCenter.chests')}</th>
            {extra.map((c, i) => (
              <th key={i}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {roster.map((m, i) => {
            const rowClass = m.player && m.siteUser
              ? 'roster-member'
              : m.player
                ? 'roster-nonmember'
                : 'roster-left'
            return (
              <tr key={m.player ? m.player.name : m.siteUser?.uid} className={rowClass}>
                <td className="roster-rank" data-label="#">{i + 1}</td>
                <td className="roster-name" data-label={t('members.name')}>
                  <span className="roster-name-text">{m.player ? m.player.name : (m.siteUser?.displayName ?? '')}</span>
                  {m.siteUser && m.player && (
                    <span className="roster-name-badge ok" title={t('roster.isMember')}>✅</span>
                  )}
                  {m.siteUser && !m.player && (
                    <span className="roster-name-badge left" title={t('roster.leftClan')}>🚪</span>
                  )}
                </td>
                <td className="roster-lvl" data-label={t('gameCenter.level')}>
                  {m.player ? (
                    <span className={`guard-badge g-${m.player.guardsLevel ?? 0}`}>
                      {guardLabel(m.player.guardsLevel)}
                    </span>
                  ) : (
                    <span className="roster-not-member">—</span>
                  )}
                </td>
                <td className="roster-num" data-label={t('gameCenter.points')}>{m.player ? shortNumber(m.player.points ?? 0) : '—'}</td>
                <td className="roster-num" data-label={t('gameCenter.chests')}>{m.player ? shortNumber(m.player.chests ?? 0) : '—'}</td>
                {extra.map((c, ci) => (
                  <td key={ci} data-label={c.header || ' '}>{c.render(m)}</td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}