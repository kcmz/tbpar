import { useTranslation } from 'react-i18next'
import { LANGUAGES, setLanguage } from '../i18n'
import { useAuth } from '../contexts/AuthContext'

// İlk açılışta gösterilen dil seçimi — kullanıcı hiç dil seçmemişse
// (localStorage'da 'par-lang' yoksa) sayfa bu ekranla başlar.
export default function LangPicker({ onPick }: { onPick: () => void }) {
  const { t } = useTranslation()
  const { profile } = useAuth()

  return (
    <div className="lang-picker">
      <div className="lang-picker-card">
        <div className="lang-picker-brand">
          ⚔️ {t('clanName')} · {t('kingdom')}
        </div>
        <h1>🌐 {t('langPicker.title')}</h1>
        <p>{t('langPicker.hint')}</p>
        <div className="lang-picker-grid">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => {
                setLanguage(l.code, profile?.uid ?? null)
                onPick()
              }}
            >
              <span aria-hidden="true">{l.flag}</span> {l.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}