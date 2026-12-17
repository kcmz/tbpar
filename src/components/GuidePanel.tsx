import { useTranslation } from 'react-i18next'
import { GUIDE, type GuideKey } from '../lib/epicGuide'

// Kart içi rehber paneli: her bölümün kendi kartında, resim + hangi alanı
// doldurduğu etiketleriyle gösterilir. Resme tıklayınca tam boyut açılır.
export default function GuidePanel({ section, onClose }: { section: GuideKey; onClose: () => void }) {
  const { t } = useTranslation()
  const guide = GUIDE[section]

  return (
    <div className="guide-inline">
      <div className="guide-inline-head">
        <b>
          🖼️ {t(guide.titleKey)} — {t('calc.guide.title')}
        </b>
        <button type="button" className="btn btn-ghost calc-guide-btn" onClick={onClose}>
          ✕ {t('calc.guide.close')}
        </button>
      </div>

      <div className="guide-grid">
        {guide.items.map((item) => (
          <figure className="guide-item" key={item.textKey}>
            <a
              href={item.remote}
              target="_blank"
              rel="noopener noreferrer"
              title={t('calc.guide.openFull')}
            >
              <img
                src={item.img}
                alt={t(item.titleKey)}
                onError={(e) => {
                  // Yerel kopya yüklenemezse doğrudan kaynak adresten göster
                  const el = e.currentTarget
                  if (el.dataset.fallback !== '1') {
                    el.dataset.fallback = '1'
                    el.src = item.remote
                  }
                }}
              />
            </a>
            <figcaption>
              <b>{t(item.titleKey)}</b>
              <p>{t(item.textKey)}</p>
              {item.chips.length > 0 && (
                <div className="guide-chips">
                  {item.chips.map((c) => (
                    <span className="guide-chip" key={c}>
                      {c}
                    </span>
                  ))}
                </div>
              )}
            </figcaption>
          </figure>
        ))}
      </div>

      <p className="guide-source">
        <a href="https://totalcalculator.org/epic-tutorial.php" target="_blank" rel="noopener noreferrer">
          {t('calc.guide.source')} ↗
        </a>
      </p>
    </div>
  )
}
