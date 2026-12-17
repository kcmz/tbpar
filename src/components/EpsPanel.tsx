import { useTranslation } from 'react-i18next'
import { useEpsCalc } from '../hooks/useEpsCalc'
import { epsExactSample } from '../lib/epsLocalCalc'

// K122 Epic Stack Calculator (calc2) — G/S/M seviye + tier ve Leadership ile yığın listesi.
// İki AYNI DEĞİL ayrı arayüz (Calc sayfasında iki sekme):
//   mode="remote" → ⚔️ k122.net (canlı): her zaman vekil servise gider, erişim hatasını gösterir.
//   mode="local"  → ⚡ Yerel           : ASLA ağa gitmez; birikmiş kalibrasyonla cihazda üretir.
// Girdiler ve kalibrasyon calc/{uid} altında saklanır; iki sekme aynı durumu paylaşır.

export type EpsMode = 'remote' | 'local'

const LEVELS_9 = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
const LEVELS_M = ['3', '4', '5', '6', '7', '8', '9']
const TIERS = ['1', '2', '3', '4']

function SelectField({
  label,
  value,
  options,
  onChange,
  prefix,
}: {
  label: string
  value: string
  options: string[]
  onChange: (v: string) => void
  prefix?: string
}) {
  return (
    <label className="calc-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o} value={o}>
            {prefix ? `${prefix}${o}` : o}
          </option>
        ))}
      </select>
    </label>
  )
}

export default function EpsPanel({
  mode,
  onSwitchMode,
  showLocalLinks = true,
}: {
  mode: EpsMode
  onSwitchMode: (m: EpsMode) => void
  /** ⚡ Yerel sekme gizliyken yerel sekmeye geçiş bağlantıları da gizlenir */
  showLocalLinks?: boolean
}) {
  const { t } = useTranslation()
  const {
    values,
    setValue,
    loaded,
    items,
    sourceUrl,
    calculating,
    local,
    error,
    info,
    samples,
    calcLocal,
    calcRemote,
  } = useEpsCalc()

  const isLocal = mode === 'local'
  const lNum = Number(values.l)
  const hasExact = Number.isFinite(lNum) && lNum > 0 && epsExactSample(samples, lNum) !== null
  const readyLs = samples.map((s) => s.l).sort((a, b) => a - b)

  /** Yerel örnek seçilip anında hesaplanır (ağ yok). */
  function runLocalAt(l: number) {
    setValue('l', String(l))
    calcLocal()
  }

  return (
    <>
      {/* ---- G/S/M + Leadership formu ---- */}
      <div className="card calc-card">
        <div className="calc-card-head">
          <h2>{isLocal ? `⚡ ${t('eps.titleLocal')}` : `⚔️ ${t('eps.title')}`}</h2>
          {!isLocal && sourceUrl && (
            <a className="link-btn" href={sourceUrl} target="_blank" rel="noopener noreferrer">
              {t('eps.source')} ↗
            </a>
          )}
        </div>
        <p className="calc-note">{t(isLocal ? 'eps.localNote' : 'eps.hint')}</p>

        <div className="eps-form">
          <div className="eps-row">
            <span className="eps-row-label">G</span>
            <SelectField
              label={t('eps.level')}
              value={values.g}
              options={LEVELS_9}
              onChange={(v) => setValue('g', v)}
              prefix="G"
            />
            <SelectField label={t('eps.tier')} value={values.gt} options={TIERS} onChange={(v) => setValue('gt', v)} />
          </div>
          <div className="eps-row">
            <span className="eps-row-label">S</span>
            <SelectField
              label={t('eps.level')}
              value={values.s}
              options={LEVELS_9}
              onChange={(v) => setValue('s', v)}
              prefix="S"
            />
            <SelectField label={t('eps.tier')} value={values.st} options={TIERS} onChange={(v) => setValue('st', v)} />
          </div>
          <div className="eps-row">
            <span className="eps-row-label">M</span>
            <SelectField
              label={t('eps.level')}
              value={values.m}
              options={LEVELS_M}
              onChange={(v) => setValue('m', v)}
              prefix="M"
            />
            <SelectField label={t('eps.tier')} value={values.mt} options={TIERS} onChange={(v) => setValue('mt', v)} />
          </div>
          <div className="eps-row">
            <label className="calc-field calc-field-wide">
              <span>{t('eps.leadership')}</span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={16}
                value={values.l}
                placeholder={t('eps.leadershipPh')}
                onChange={(e) => setValue('l', e.target.value)}
              />
            </label>
            {isLocal && hasExact && (
              <button className="btn btn-gold" onClick={() => calcLocal()} disabled={!loaded}>
                ⚡ {t('eps.calcLocal')}
              </button>
            )}
            {!isLocal && (
              <button className="btn btn-gold" onClick={() => void calcRemote()} disabled={calculating || !loaded}>
                🌐 {calculating ? t('eps.calculating') : t('eps.calcRemote')}
              </button>
            )}
          </div>
        </div>

        {/* ---- Yerel sekme: yerleşik veri durumu (kalibrasyon uyarısı / yönlendirme YOK) ---- */}
        {isLocal && samples.length === 0 && (
          <p className="calc-note">
            <i>{t('eps.noLocalData')}</i>
          </p>
        )}
        {isLocal && samples.length > 0 && (
          <div className="eps-chips">
            <span className="eps-chips-label">
              {t('eps.readyL', { n: samples.length })}
              {hasExact ? ` · ${t('eps.localReadyNow')}` : ` · ${t('eps.pickReady')}`}
            </span>
            <div className="eps-chips-list">
              {readyLs.map((l) => (
                <button
                  key={l}
                  type="button"
                  className={`eps-chip${l === lNum ? ' active' : ''}`}
                  onClick={() => runLocalAt(l)}
                  disabled={!loaded}
                >
                  {l.toLocaleString('tr-TR')}
                </button>
              ))}
            </div>
          </div>
        )}

        {error && error !== 'eps.needCalib' && <div className="calc-error">⚠️ {t(error)}</div>}
        {info && showLocalLinks && (
          <div className="eps-info">
            ℹ️ {t(info)}
            <button type="button" className="btn btn-ghost btn-small" onClick={() => onSwitchMode('local')}>
              ⚡ {t('eps.gotoLocal')}
            </button>
          </div>
        )}
        <p className="calc-note">
          <i>{t('eps.saveHint')}</i>
        </p>
      </div>

      {/* ---- Sonuç: birlik listesi ---- */}
      <div className="card calc-card">
        <div className="calc-card-head">
          <h2>🪖 {t('eps.result')}</h2>
          {items && items.length > 0 && (
            <span className="eps-total" title={t(local ? 'eps.localHint' : 'eps.remoteHint')}>
              {local ? '⚡ ' : '🌐 '}
              {t('eps.units', { n: items.length })}
            </span>
          )}
        </div>
        {items && items.length > 0 ? (
          <div className="eps-grid">
            {items.map((it) => (
              <div className="eps-unit" key={it.name + it.count}>
                <img
                  src={it.img}
                  alt=""
                  loading="lazy"
                  onError={(e) => (e.currentTarget.style.visibility = 'hidden')}
                />
                <div className="eps-unit-info">
                  <b className="eps-unit-name">{it.name}</b>
                  <span className="eps-unit-count">× {it.count}</span>
                  <span className="eps-unit-health">{it.health}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty-msg">{t('eps.empty')}</p>
        )}
      </div>
    </>
  )
}

