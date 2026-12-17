import { BRAND, type Brand } from '../brand'

// Tema renklerini :root CSS değişkenlerine uygular (styles.css default'larını override eder).
// main.tsx'te render'dan ÖNCE çağrılır — ilk boyamada doğru renkler görünsün.
// Firestore'dan güncel tema yüklenince BrandContext tekrar çağırır (canlı önizleme).
export function applyBrandTheme(brand: Brand = BRAND) {
  const s = document.documentElement.style
  s.setProperty('--gold', brand.theme.gold)
  s.setProperty('--gold-dark', brand.theme.goldDark)
  s.setProperty('--gold-light', brand.theme.goldLight)
  s.setProperty('--bg', brand.theme.bg)
  s.setProperty('--bg-card', brand.theme.bgCard)
  s.setProperty('--bg-card-hover', brand.theme.bgCardHover)
  s.setProperty('--steel', brand.theme.steel)
  s.setProperty('--text', brand.theme.text)
  s.setProperty('--text-dim', brand.theme.textDim)
  s.setProperty('--red', brand.theme.red)
  s.setProperty('--red-bright', brand.theme.redBright)
  s.setProperty('--border', brand.theme.border)
}
