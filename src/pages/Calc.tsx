import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useEpicCalc, type SlotKey } from '../hooks/useEpicCalc'
import GuidePanel from '../components/GuidePanel'
import EpsPanel from '../components/EpsPanel'
import type { GuideKey } from '../lib/epicGuide'
import {
  BONUS_ROWS,
  ENEMY_OPTIONS,
  GENERAL_NUMBERS,
  HEDGE_OPTIONS,
  LEVEL_OPTIONS,
  MERC_TABLES,
  MISSING_G,
  MISSING_S,
  MM_OPTIONS,
  OPTIONAL_ROWS,
  STACK_TYPES,
  CAT_ROWS,
  computeVisibility,
} from '../lib/epicFields'

// Sayısal alan — kaynaktaki odakta 0'ı temizleme davranışıyla.
// integer: yığın/tank sayıları tam sayı adımlarla artıp azalır.
function NumField({
  name,
  label,
  value,
  onChange,
  large,
  integer,
  min,
  max,
}: {
  name: string
  label: string
  value: string
  onChange: (name: string, val: string) => void
  large?: boolean
  integer?: boolean
  min?: number
  max?: number
}) {
  const [focused, setFocused] = useState(false)
  const shown = focused && value === '0' ? '' : value

  function commit(raw: string) {
    if (raw === '') {
      onChange(name, '0')
      return
    }
    let n = Number(raw)
    if (!Number.isFinite(n)) {
      onChange(name, '0')
      return
    }
    if (integer) n = Math.round(n)
    if (typeof min === 'number') n = Math.max(min, n)
    if (typeof max === 'number') n = Math.min(max, n)
    onChange(name, integer ? String(n) : raw === String(n) ? raw : String(n))
  }

  return (
    <label className={`calc-field${large ? ' calc-field-lg' : ''}`}>
      <span>{label}:</span>
      <input
        type="number"
        step={integer ? 1 : 0.1}
        min={min}
        max={max}
        value={shown}
        onFocus={() => setFocused(true)}
        onBlur={(e) => {
          setFocused(false)
          commit(e.target.value)
        }}
        onChange={(e) => {
          const raw = e.target.value
          if (raw === '') {
            onChange(name, '')
            return
          }
          // Tam sayı alanlarında ondalık/geçersiz girişi anında yuvarla
          if (integer) {
            const n = Number(raw)
            if (!Number.isFinite(n)) return
            let r = Math.round(n)
            if (typeof min === 'number') r = Math.max(min, r)
            if (typeof max === 'number') r = Math.min(max, r)
            onChange(name, String(r))
          } else {
            onChange(name, raw)
          }
        }}
      />
    </label>
  )
}

function CheckField({
  name,
  label,
  checked,
  onChange,
  disabled,
}: {
  name: string
  label: string
  checked: boolean
  onChange: (name: string, checked: boolean) => void
  disabled?: boolean
}) {
  return (
    <label className={`calc-check${disabled ? ' calc-check-off' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(name, e.target.checked)}
      />
      <span>{label}</span>
    </label>
  )
}

export default function Calc() {
  const { t } = useTranslation()
  const {
    values,
    setValue,
    presets,
    activeSlot,
    selectSlot,
    copySlot,
    loaded,
    savedAt,
    result,
    sourceUrl,
    calculating,
    error,
    calculate,
    clear,
  } = useEpicCalc()
  const [showMerc, setShowMerc] = useState(false)
  // Araç sekmeleri: main = Epic Army Stacking (totalcalculator),
  // eps = K122 Epic Stack (calc2, canlı k122.net erişimi), epsLocal = aynı hesap cihazda (ağ yok)
  const [tab, setTab] = useState<'main' | 'eps' | 'epsLocal'>('main')
  // ⚡ Yerel Epic Stack sekmesi ŞİMDİLİK gizli (yerleşik kalibrasyon paketi ve yerel motor
  // hazır, kod yerinde duruyor). Geri açmak için true yapmak yeterli.
  const SHOW_EPS_LOCAL = false
  // Kopyalama geri bildirimi (hangi slota kopyalandı)
  const [copied, setCopied] = useState<SlotKey | null>(null)
  // Bölüm bazlı rehber paneli (hangi alana hangi ekrandan bilgi gelir)
  const [guide, setGuide] = useState<GuideKey | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  const vis = useMemo(() => computeVisibility(values), [values])
  const slots: SlotKey[] = ['1', '2', '3']

  const setCheck = (name: string, checked: boolean) =>
    setValue(name, checked ? 'on' : '')

  // Aktif slottaki ayarları seçilen slota kopyala (onaylı)
  function handleCopy(to: SlotKey) {
    const name = presets[to].t?.trim() ? presets[to].t : t('calc.slots.slot', { n: to })
    if (!window.confirm(t('calc.slots.copyConfirm', { n: to, name, from: activeSlot }))) return
    copySlot(to)
    setCopied(to)
    window.setTimeout(() => setCopied(null), 3500)
  }

  // Rehber panelini aç/kapat (aynı anda tek panel)
  function toggleGuide(section: GuideKey) {
    setGuide((cur) => (cur === section ? null : section))
  }

  // Sonuç geldiğinde çıktı bölümüne kay
  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [result])

  function handleClear() {
    if (window.confirm(t('calc.clearConfirm'))) clear()
  }

  return (
    <div className="page">
      <section className="section calc-page">
        <div className="section-head">
          <h1>🧮 {t('calc.title')}</h1>
        </div>
        <p className="calc-subtitle">{t('calc.subtitle')}</p>

        {/* Araç sekmeleri: 1) Epic Army Stacking  2) K122 Epic Stack (canlı)  3) Yerel Epic Stack */}
        <div className="calc-tabs">
          <button
            type="button"
            className={`calc-tab${tab === 'main' ? ' active' : ''}`}
            onClick={() => setTab('main')}
          >
            🧮 {t('calc.tabMain')}
          </button>
          <button
            type="button"
            className={`calc-tab${tab === 'eps' ? ' active' : ''}`}
            onClick={() => setTab('eps')}
          >
            ⚔️ {t('calc.tabEps')}
          </button>
          {SHOW_EPS_LOCAL && (
            <button
              type="button"
              className={`calc-tab${tab === 'epsLocal' ? ' active' : ''}`}
              onClick={() => setTab('epsLocal')}
            >
              ⚡ {t('calc.tabEpsLocal')}
            </button>
          )}
        </div>

        {tab === 'eps' && (
          <EpsPanel
            mode="remote"
            showLocalLinks={SHOW_EPS_LOCAL}
            onSwitchMode={(m) => setTab(m === 'local' ? 'epsLocal' : 'eps')}
          />
        )}
        {SHOW_EPS_LOCAL && tab === 'epsLocal' && (
          <EpsPanel mode="local" onSwitchMode={(m) => setTab(m === 'local' ? 'epsLocal' : 'eps')} />
        )}
        {tab === 'main' && (
          <>

        {/* ---- Kayıtlı ayarlar: 3 slot (farklı birlik/ayar kombinasyonları) ---- */}
        <div className="card calc-card calc-slots">
          <div className="calc-card-head">
            <h2>🗂️ {t('calc.slots.title')}</h2>
          </div>
          <div className="calc-slot-row">
            {slots.map((s) => (
              <button
                key={s}
                type="button"
                className={`calc-slot${activeSlot === s ? ' active' : ''}`}
                onClick={() => selectSlot(s)}
                disabled={!loaded}
              >
                <span className="calc-slot-n">{s}</span>
                <span className="calc-slot-name">
                  {presets[s].t?.trim() ? presets[s].t : t('calc.slots.slot', { n: s })}
                </span>
              </button>
            ))}
          </div>
          {/* Aktif slottaki ayarları diğer slota kopyala */}
          <div className="calc-slot-copy">
            <span className="calc-group-label">
              {t('calc.slots.copyLabel', { n: activeSlot })}
            </span>
            {slots
              .filter((s) => s !== activeSlot)
              .map((s) => (
                <button
                  key={s}
                  type="button"
                  className="calc-slot-copy-btn"
                  title={t('calc.slots.copyTo', { n: s })}
                  onClick={() => handleCopy(s)}
                  disabled={!loaded}
                >
                  → {s}
                </button>
              ))}
            {copied && <span className="calc-slot-copied">✔ {t('calc.slots.copyOk', { n: copied })}</span>}
          </div>
          <p className="calc-note">{t('calc.slots.hint')}</p>
          {savedAt > 0 && <p className="calc-save-hint">💾 {t('calc.saveHint')}</p>}
        </div>

        {/* ---- Kurulum ---- */}
        <div className="card calc-card">
          <h2>{t('calc.setup')}</h2>
          <div className="calc-levels">
            {(['g', 's', 'm', 'c'] as const).map((k) => (
              <label key={k} className="calc-field">
                <span>{k.toUpperCase()}</span>
                <select value={values[k]} onChange={(e) => setValue(k, e.target.value)}>
                  {LEVEL_OPTIONS[k].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>

          <div className="calc-sub">{t('calc.missing')}</div>
          <div className="calc-check-group">
            <span className="calc-group-label">G:</span>
            {MISSING_G.map((f) => (
              <CheckField
                key={f.name}
                name={f.name}
                label={f.label}
                checked={values[f.name] === 'on'}
                onChange={setCheck}
                disabled={vis.hidden.has(f.name)}
              />
            ))}
          </div>
          <div className="calc-check-group">
            <span className="calc-group-label">S:</span>
            {MISSING_S.map((f) => (
              <CheckField
                key={f.name}
                name={f.name}
                label={f.label}
                checked={values[f.name] === 'on'}
                onChange={setCheck}
                disabled={vis.hidden.has(f.name)}
              />
            ))}
          </div>

          <div className="calc-check-col">
            <CheckField
              name="x1"
              label={t('calc.x1')}
              checked={values.x1 === 'on'}
              onChange={setCheck}
            />
            <CheckField
              name="x3"
              label={t('calc.x3')}
              checked={values.x3 === 'on'}
              onChange={setCheck}
            />
            <CheckField
              name="x5"
              label={t('calc.x5')}
              checked={values.x5 === 'on'}
              onChange={setCheck}
              disabled={vis.hidden.has('x5')}
            />
            <CheckField
              name="x2"
              label={t('calc.x2')}
              checked={values.x2 === 'on'}
              onChange={setCheck}
            />
            <CheckField
              name="x4"
              label={t('calc.x4')}
              checked={values.x4 === 'on'}
              onChange={setCheck}
            />
          </div>
        </div>

        {/* ---- Bonuslar ---- */}
        <div className="card calc-card">
          <div className="calc-card-head">
            <h2>{t('calc.bonuses')}</h2>
            <button
              type="button"
              className="btn btn-ghost calc-guide-btn"
              onClick={() => toggleGuide('bonuses')}
            >
              🖼️ {t('calc.guide.btn')}
            </button>
          </div>
          {guide === 'bonuses' && (
            <GuidePanel section="bonuses" onClose={() => setGuide(null)} />
          )}
          <p className="calc-note">
            <i>{t('calc.required')}</i>
          </p>
          <div className="calc-field-grid">
            <NumField
              name="epics"
              label={t('calc.epics')}
              value={values.epics}
              onChange={setValue}
              large
            />
          </div>
          {BONUS_ROWS.map((row) => {
            if (!vis.rows[row.key]) return null
            return (
              <div className="calc-field-grid" key={row.key}>
                {row.fields.map((f) => (
                  <NumField
                    key={f.name}
                    name={f.name}
                    label={f.label}
                    value={values[f.name]}
                    onChange={setValue}
                  />
                ))}
              </div>
            )
          })}

          <p className="calc-note">
            <i>{t('calc.optional')}</i>
          </p>
          {OPTIONAL_ROWS.map((row) => {
            if (!vis.rows[row.key]) return null
            return (
              <div className="calc-field-grid" key={row.key}>
                {row.fields.map((f) => (
                  <NumField
                    key={f.name}
                    name={f.name}
                    label={f.label}
                    value={values[f.name]}
                    onChange={setValue}
                  />
                ))}
              </div>
            )
          })}
        </div>

        {/* ---- Paralı askerler ---- */}
        <div className="card calc-card">
          <h2>{t('calc.mercs')}</h2>
          <div className="calc-field-row">
            <label className="calc-field">
              <span>{t('calc.mmMode')}</span>
              <select value={values.mm} onChange={(e) => setValue('mm', e.target.value)}>
                {MM_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setShowMerc((s) => !s)}
            >
              {showMerc ? t('calc.hideMerc') : t('calc.showMerc')}
            </button>
          </div>
          {showMerc &&
            MERC_TABLES.filter((tbl) => vis.tables[tbl.key]).map((tbl) => (
              <div className="calc-field-grid" key={tbl.key}>
                {tbl.fields.map((f) => {
                  const cat = CAT_ROWS.find((c) => c.name === f.name)
                  if (cat && !vis.rows[cat.key]) return null
                  return (
                    <NumField
                      key={f.name}
                      name={f.name}
                      label={f.label}
                      value={values[f.name]}
                      onChange={setValue}
                    />
                  )
                })}
              </div>
            ))}
        </div>

        {/* ---- Genel ---- */}
        <div className="card calc-card">
          <div className="calc-card-head">
            <h2>{t('calc.general')}</h2>
            <button
              type="button"
              className="btn btn-ghost calc-guide-btn"
              onClick={() => toggleGuide('general')}
            >
              🖼️ {t('calc.guide.btn')}
            </button>
          </div>
          {guide === 'general' && <GuidePanel section="general" onClose={() => setGuide(null)} />}
          <div className="calc-field-grid">
            {GENERAL_NUMBERS.map((f) => (
              <NumField
                key={f.name}
                name={f.name}
                label={f.label}
                value={values[f.name]}
                onChange={setValue}
                large
              />
            ))}
          </div>

          <div className="calc-general-grid">
            <div className="calc-stacks">
              <NumField
                name="gst"
                label="G stacks"
                value={values.gst}
                onChange={setValue}
                integer
                min={0}
                max={32}
              />
              <NumField
                name="sst"
                label="S stacks"
                value={values.sst}
                onChange={setValue}
                integer
                min={0}
                max={24}
              />
              <NumField
                name="mst"
                label="M stacks"
                value={values.mst}
                onChange={setValue}
                integer
                min={0}
                max={28}
              />
              <NumField
                name="cst"
                label="C tanks"
                value={values.cst}
                onChange={setValue}
                integer
                min={0}
                max={9}
              />
            </div>
            <div className="calc-check-col">
              <CheckField
                name="rec"
                label={t('calc.rec')}
                checked={values.rec === 'on'}
                onChange={setCheck}
              />
              <div className="calc-sub">{t('calc.epicTarget')}</div>
              {ENEMY_OPTIONS.map(([v, l]) => (
                <label className="calc-check" key={v}>
                  <input
                    type="radio"
                    name="e"
                    value={v}
                    checked={values.e === v}
                    onChange={() => setValue('e', v)}
                  />
                  <span>{l}</span>
                </label>
              ))}
              <div className="calc-sub">{t('calc.stackTypes')}</div>
              {STACK_TYPES.map((f) => (
                <CheckField
                  key={f.name}
                  name={f.name}
                  label={f.label}
                  checked={values[f.name] === 'on'}
                  onChange={setCheck}
                />
              ))}
              <CheckField
                name="am"
                label={t('calc.am')}
                checked={values.am === 'on'}
                onChange={setCheck}
              />
            </div>
          </div>

          <div className="calc-field-row">
            <label className="calc-field calc-field-wide">
              <span>{t('calc.hedge')}</span>
              <select value={values.hedge} onChange={(e) => setValue('hedge', e.target.value)}>
                {HEDGE_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="calc-field calc-field-wide">
              <span>{t('calc.titleField')}</span>
              <input
                type="text"
                maxLength={24}
                value={values.t}
                onChange={(e) => setValue('t', e.target.value)}
                placeholder={t('calc.titlePh')}
              />
            </label>
          </div>

          <div className="calc-check-col">
            <CheckField
              name="full"
              label={t('calc.showDesign')}
              checked={values.full === 'on'}
              onChange={setCheck}
            />
            <CheckField
              name="json"
              label={t('calc.addJson')}
              checked={values.json === 'on'}
              onChange={setCheck}
            />
          </div>
        </div>

        {/* ---- Aksiyonlar ---- */}
        <div className="calc-actions">
          <button className="btn btn-gold" onClick={calculate} disabled={calculating || !loaded}>
            {calculating ? t('calc.calculating') : t('calc.calculate')}
          </button>
          <button className="btn btn-ghost" onClick={handleClear}>
            {t('calc.clear')}
          </button>
        </div>
        {error && <p className="calc-error">⚠️ {t('calc.error')}</p>}

        {/* ---- Sonuç ---- */}
        <div className="card calc-card calc-result" ref={resultRef} id="output">
          <div className="section-head">
            <h2>📊 {t('calc.result')}</h2>
            <div className="calc-result-actions">
              <button
                type="button"
                className="btn btn-ghost calc-guide-btn"
                onClick={() => toggleGuide('result')}
              >
                🖼️ {t('calc.guide.btn')}
              </button>
              {sourceUrl && (
                <a
                  className="link-btn"
                  href={sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t('calc.openSource')} ↗
                </a>
              )}
            </div>
          </div>
          {guide === 'result' && <GuidePanel section="result" onClose={() => setGuide(null)} />}
          {result ? (
            <pre className="calc-output">
              {result.map((line, i) => (
                <span key={i} className={`out-${line.cls}`}>
                  {line.text ? line.text : '\u00A0'}
                  {'\n'}
                </span>
              ))}
            </pre>
          ) : (
            <p className="empty-msg">{t('calc.resultEmpty')}</p>
          )}
        </div>
          </>
        )}
      </section>
    </div>
  )
}

