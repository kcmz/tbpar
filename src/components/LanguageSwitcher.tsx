import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { LANGUAGES, setLanguage } from '../i18n'
import { useAuth } from '../contexts/AuthContext'

export default function LanguageSwitcher() {
  const { i18n } = useTranslation()
  const { profile } = useAuth()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = LANGUAGES.find((l) => l.code === i18n.language?.slice(0, 2)) ?? LANGUAGES[1]

  // Dışarı tıklayınca kapat
  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [])

  return (
    <div className="lang-switcher" ref={ref}>
      <button
        className="lang-current"
        onClick={() => setOpen((o) => !o)}
        aria-label="Language"
        title={current.label}
      >
        <span aria-hidden="true">{current.flag}</span>
        <span className="lang-caret">▾</span>
      </button>
      {open && (
        <div className="lang-menu">
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              className={l.code === current.code ? 'active' : ''}
              onClick={() => {
                setLanguage(l.code, profile?.uid ?? null)
                setOpen(false)
              }}
            >
              <span aria-hidden="true">{l.flag}</span> {l.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
