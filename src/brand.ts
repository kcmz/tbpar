// ===========================================================================
// BRAND — White-label klan kimliği (TEK KONFIG DOSYASI)
// ---------------------------------------------------------------------------
// Başka bir klana kurmak için öncelikle SADECE bu dosyayı düzenleyin.
// Ayrıca güncellenecekler (detay: README.md → "Başka bir klana kurma"):
//   - public/brand/logo.jpg, public/brand/main.jpg   → kendi görselleriniz
//   - src/i18n/*.json → clanName, clanFull, kingdom, home.tagline, links.disclaimer
//   - functions/brand.js → e-posta / siteUrl ayarları
//   - .env → kendi Firebase config
//   - .firebaserc → kendi Firebase proje id
// ===========================================================================

export interface Brand {
  /** Kısa ad — logo yanı, footer, e-posta konusu, apple-mobile-web-app-title */
  name: string
  /** Tam ad — footer, manifest name */
  full: string
  /** Krallık — footer, title */
  kingdom: string
  /** Slogan (tek dil, İngilizce) — <title> */
  tagline: string
  /** Meta description — index.html, manifest */
  description: string
  contact: {
    adminEmail: string
    mailFrom: string
    mailReplyTo: string
    siteUrl: string
  }
  /** Tema renkleri — styles.css :root default'larını runtime'da override eder */
  theme: {
    gold: string
    goldDark: string
    goldLight: string
    bg: string
    bgCard: string
    bgCardHover: string
    steel: string
    text: string
    textDim: string
    red: string
    redBright: string
    border: string
    themeColor: string
  }
  /** Varlık yolları (public/ altında) */
  assets: {
    logo: string
    hero: string
  }
}

export const BRAND: Brand = {
  name: 'PAR',
  full: 'Power and Respect',
  kingdom: 'Kingdom 92',
  tagline: 'Power and Respect — TotalBattle Kingdom 92',
  description: 'PAR (Power and Respect) — TotalBattle Kingdom 92 clan site',
  contact: {
    adminEmail: 'bahadir.kacmaz@gmail.com',
    mailFrom: 'PAR Klanı <tbparklan@gmail.com>',
    mailReplyTo: 'tbparklan@gmail.com',
    siteUrl: 'https://tbpar.web.app',
  },
  theme: {
    gold: '#d4af37',
    goldDark: '#c9a227',
    goldLight: '#f0d878',
    bg: '#14161a',
    bgCard: '#1e2127',
    bgCardHover: '#262a32',
    steel: '#9aa3b2',
    text: '#e8e6e0',
    textDim: '#a8a6a0',
    red: '#7a1f1f',
    redBright: '#c0392b',
    border: '#3a3f4a',
    themeColor: '#14161a',
  },
  assets: {
    logo: '/brand/logo.jpg',
    hero: '/brand/main.jpg',
  },
}
