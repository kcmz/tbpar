import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { doc, updateDoc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import tr from './tr.json'
import en from './en.json'
import es from './es.json'
import de from './de.json'
import pt from './pt.json'
import pl from './pl.json'
import fr from './fr.json'
import it from './it.json'
import ru from './ru.json'

export const LANGUAGES = [
  { code: 'tr', label: 'Türkçe', flag: '🇹🇷' },
  { code: 'en', label: 'English', flag: '🇬🇧' },
  { code: 'ru', label: 'Русский', flag: '🇷🇺' },
  { code: 'es', label: 'Español', flag: '🇪🇸' },
  { code: 'de', label: 'Deutsch', flag: '🇩🇪' },
  { code: 'pt', label: 'Português', flag: '🇵🇹' },
  { code: 'pl', label: 'Polski', flag: '🇵🇱' },
  { code: 'fr', label: 'Français', flag: '🇫🇷' },
  { code: 'it', label: 'Italiano', flag: '🇮🇹' },
] as const

const saved = localStorage.getItem('par-lang')
// Varsayılan dil her zaman İngilizce'dir (tarayıcı dili dikkate alınmaz);
// kullanıcı ilk açılışta LangPicker ile seçer, seçim localStorage'a yazılır.
const initialLang =
  saved && LANGUAGES.some((l) => l.code === saved)
    ? saved
    : 'en'

i18n.use(initReactI18next).init({
  resources: {
    tr: { translation: tr },
    en: { translation: en },
    es: { translation: es },
    de: { translation: de },
    pt: { translation: pt },
    pl: { translation: pl },
    fr: { translation: fr },
    it: { translation: it },
    ru: { translation: ru },
  },
  lng: initialLang,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
})

export function setLanguage(lang: string, uid?: string | null) {
  localStorage.setItem('par-lang', lang)
  i18n.changeLanguage(lang)
  document.documentElement.lang = lang
  // Giriş yapılmışsa tercih Firestore'a da kaydedilir (cihazlar arası senkron)
  if (uid) {
    updateDoc(doc(db, 'users', uid), { language: lang }).catch(() => {})
  }
}

export default i18n
