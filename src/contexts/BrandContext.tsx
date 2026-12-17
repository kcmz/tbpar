import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { doc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore'
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage'
import { db, storage } from '../lib/firebase'
import { BRAND, type Brand } from '../brand'
import { applyBrandTheme } from '../lib/applyBrandTheme'
import { setNotifIcon } from '../lib/notifications'

// Firestore'da saklanan kısmi marka verisi — hiçbir alan zorunlu değil,
// gelmeyen alanlar brand.ts'teki varsayılanla (BRAND) birleştirilir.
type BrandOverrides = Partial<Omit<Brand, 'theme'>> & {
  theme?: Partial<Brand['theme']>
  assets?: Partial<Brand['assets']>
  contact?: Partial<Brand['contact']>
}

interface BrandContextValue {
  brand: Brand
  /** Marka dokümanı henüz yüklenmediyse (ilk iskelet boyamada) true */
  loading: boolean
  saveBrand: (next: BrandOverrides) => Promise<void>
  uploadBrandImage: (kind: 'logo' | 'hero', file: File) => Promise<string>
}

const BrandContext = createContext<BrandContextValue>({
  brand: BRAND,
  loading: true,
  saveBrand: async () => {},
  uploadBrandImage: async () => '',
})

/** brand.ts varsayılanı + Firestore override'larını birleştirir */
function mergeBrand(o: BrandOverrides | null | undefined): Brand {
  if (!o) return BRAND
  return {
    ...BRAND,
    ...o,
    contact: { ...BRAND.contact, ...(o.contact ?? {}) },
    theme: { ...BRAND.theme, ...(o.theme ?? {}) },
    assets: { ...BRAND.assets, ...(o.assets ?? {}) },
  }
}

export function BrandProvider({ children }: { children: ReactNode }) {
  const [brand, setBrand] = useState<Brand>(BRAND)
  const [loading, setLoading] = useState(true)

  // 1) İlk boyama öncesi varsayılan temayı uygula (görsel yoksa ilk boyama doğru renkte)
  useEffect(() => {
    applyBrandTheme(BRAND)
  }, [])

  // 2) Firestore'daki config/brand dokümanını gerçek zamanlı dinle
  useEffect(() => {
    let unsub: Unsubscribe | null = null
    try {
      unsub = onSnapshot(
        doc(db, 'config', 'brand'),
        (snap) => {
          setBrand(mergeBrand(snap.exists() ? (snap.data() as BrandOverrides) : null))
          setLoading(false)
        },
        () => setLoading(false),
      )
    } catch {
      setLoading(false)
    }
    return () => unsub?.()
  }, [])

  // 3) Tema/başlık her brand değişiminde yeniden uygula (canlı önizleme)
  useEffect(() => {
    applyBrandTheme(brand)
    setNotifIcon(brand.assets.logo)
    if (brand.theme.themeColor) {
      const meta = document.querySelector('meta[name="theme-color"]')
      if (meta) meta.setAttribute('content', brand.theme.themeColor)
    }
    document.title = `${brand.name} | ${brand.full} - ${brand.kingdom}`
  }, [brand])

  async function saveBrand(next: BrandOverrides) {
    // Sadece tanımlı alanları yaz (undefined alanları göndermeyiz)
    await setDoc(doc(db, 'config', 'brand'), next, { merge: true })
  }

  async function uploadBrandImage(kind: 'logo' | 'hero', file: File): Promise<string> {
    // Cache-busting için zaman damgası — aynı isimle tekrar yüklemede tarayıcı eskiyi göstermesin
    const path = `brand/${kind}-${Date.now()}.jpg`
    const r = ref(storage, path)
    await uploadBytes(r, file, { contentType: file.type || 'image/jpeg' })
    return getDownloadURL(r)
  }

  return (
    <BrandContext.Provider value={{ brand, loading, saveBrand, uploadBrandImage }}>
      {children}
    </BrandContext.Provider>
  )
}

export function useBrand() {
  return useContext(BrandContext)
}