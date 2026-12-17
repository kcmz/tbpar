// K122 Epic Stack — yerel hesaplama motoru (k122.net/eps bağımlılığını azaltmak için).
//
// Toplanan 67 gerçek cevap üzerinden tersine mühendislikle doğrulanan model:
//  1. Her satır bir "grup": gösterilen toplam sağlık = adet × birim canı.
//     Birim canları sabittir ve kesin tam sayıdır (EPS_UNITS; 67 dosyada %0 sapma).
//  2. Her grubun bir bütçesi (H) vardır:  adet = floor(H / can).
//     Bütçe = o gruptaki max(adet × can) değeri, ki bu tüm adetleri birebir yeniden üretir.
//     S / M / paralı asker kategorileri tek bütçe paylaşır; G'de seviye+tip başınadır.
//  3. Pencere kuralı: seçilen seviyeden geriye doğru tier (gt/st/mt) kadar seviye listelenir;
//     paralı askerler yalnızca adet ≥ 1 olduğunda görünür.
//  4. Bütçenin Leadership ve yapılandırmaya bağlı fonksiyonu sitenin sunucusundadır ve
//     kapalı formu çıkarılamadı → ilk oracle çağrısından türetilip önbelleğe alınır
//     (Firestore `epsCalib`). Aynı (yapılandırma, Leadership) için hesap artık tamamen yereldir.
//
// Not: calibScale() yalnız yaklaşım içindir; birebir sonuç aynı L örneğini gerektirir.

import { EPS_UNITS, type EpsUnit } from './epsUnits'

export { EPS_UNITS }
export type { EpsUnit }

export interface EpsItem {
  name: string
  health: string
  img: string
  count: string
}

export interface EpsValues extends Record<string, string> {
  g: string
  gt: string
  s: string
  st: string
  m: string
  mt: string
  l: string
}

/** Bir birimin bütçe anahtarı (G'de seviye+tip ayrımını korumak için ad kullanılır). */
export type EpsUnitBudgets = Record<string, number>

/** Önbelleğe alınan kalibrasyon örneği: belirli bir L için tüm grup bütçeleri. */
export interface EpsCalib {
  l: number
  u: EpsUnitBudgets
}

export function epsConfigKey(v: Pick<EpsValues, 'g' | 'gt' | 's' | 'st' | 'm' | 'mt'>): string {
  return [v.g, v.gt, v.s, v.st, v.m, v.mt].map((x) => (x === '' || x == null ? '0' : String(x))).join('-')
}

const int = (x: string | undefined, dflt: number) => {
  const n = Number(x)
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : dflt
}

/** Seçilen seviyeden geriye doğru listelenen seviyeler (tier = kaç seviye). */
function levelWindow(top: number, count: number, min: number): Set<number> {
  const set = new Set<number>()
  for (let i = 0; i < count; i++) {
    const lv = top - i
    if (lv < min) break
    set.add(lv)
  }
  return set
}

/** Yapılandırmanın penceresindeki G/S/M birimleri (+ tüm paralı askerler), sitedeki sırayla. */
export function epsWindowUnits(v: EpsValues): EpsUnit[] {
  const gL = levelWindow(int(v.g, 9), int(v.gt, 1), 1)
  const sL = levelWindow(int(v.s, 9), int(v.st, 1), 1)
  const mL = levelWindow(int(v.m, 9), int(v.mt, 1), 3)
  return EPS_UNITS.filter(
    (u) =>
      u.cat === 'merc' ||
      (u.cat === 'G' && gL.has(u.lvl)) ||
      (u.cat === 'S' && sL.has(u.lvl)) ||
      (u.cat === 'M' && mL.has(u.lvl)),
  ).sort((a, b) => a.ord - b.ord)
}

const healthText = (total: number) => 'Health: ' + total.toLocaleString('en-US')

/** Kalibrasyon örneğinden sonuç listesi üretir (adet = floor(bütçe / can)). */
export function calcEpsLocal(v: EpsValues, calib: EpsCalib): EpsItem[] {
  const out: EpsItem[] = []
  for (const u of epsWindowUnits(v)) {
    const b = calib.u[u.name]
    if (!b || b < u.hp) continue
    const n = Math.floor(b / u.hp)
    if (n < 1) continue
    out.push({ name: u.name, health: healthText(n * u.hp), img: 'images/' + u.img, count: String(n) })
  }
  return out
}

/**
 * Oracle yanıtından kalibrasyon örneği türetir.
 * KATALOGDA OLMAYAN birim varsa null döner (kataloğu güncellemek için eps_gen_units.mjs çalıştırılır).
 */
export function deriveEpsCalib(items: EpsItem[], l: number): EpsCalib | null {
  const u: EpsUnitBudgets = {}
  for (const it of items) {
    const n = Number(it.count)
    const total = Number(String(it.health).replace(/[^0-9]/g, ''))
    if (!Number.isFinite(n) || n < 1 || !Number.isFinite(total) || total <= 0) continue
    const unit = EPS_UNITS.find((x) => x.name === it.name)
    if (!unit) return null
    if (unit.hp * n !== total) return null // beklenmedik veri: temkinli davran, oracle'ı kullan
    u[unit.name] = Math.max(u[unit.name] ?? 0, total)
  }
  return Object.keys(u).length ? { l, u } : null
}

/** Kalibrasyonu L oranıyla ölçekler — YALNIZ yaklaşım (birebir aynı L örneği tercih edilir). */
export function scaleEpsCalib(calib: EpsCalib, l: number): EpsCalib {
  const ratio = calib.l > 0 ? l / calib.l : 1
  const u: EpsUnitBudgets = {}
  for (const [k, v] of Object.entries(calib.u)) u[k] = Math.round(v * ratio)
  return { l, u }
}

/** Önbellekte bu L için birebir örnek var mı? */
export function epsExactSample(samples: EpsCalib[], l: number): EpsCalib | null {
  return samples.find((s) => s.l === l) ?? null
}

/** En yakın örnek (yaklaşık sonuç üretmek için kullanılırsa UI'da belirtilmelidir). */
export function epsNearestSample(samples: EpsCalib[], l: number): EpsCalib | null {
  if (!samples.length) return null
  return samples.reduce((a, b) => (Math.abs(b.l - l) < Math.abs(a.l - l) ? b : a))
}
