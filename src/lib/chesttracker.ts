/**
 * ChestTracker (chesttracker.com) genel API istemcisi.
 *
 * Not: ChestTracker'ın web arayüzü kapalı görünse de genel (public) JSON uçları vardır.
 * Paylaşım sayfası "İncele → Network" ile incelendiğinde şu istekler görülür:
 *   GET https://api.chesttracker.com/v1/chests/public/{code}/settings
 *   GET https://api.chesttracker.com/v1/chests/public/{code}
 * Bu uçlar CORS'a açıktır (Access-Control-Allow-Origin: *), bu yüzden tarayıcıdan
 * doğrudan okunabilirler.
 */

export const CHESTTRACKER_API = 'https://api.chesttracker.com'

/** Klanın ChestTracker paylaşım kodu (Hızlı Erişim'de link yoksa bu kullanılır) */
export const DEFAULT_SHARE_CODE = 'G4UE8JWYL4'

export interface ChestCategory {
  chests?: number
  points?: number
}

export interface ChestPlayer {
  name: string
  aliases?: string[]
  joinedAt?: string
  createdAt?: string
  guardsLevel?: number
  penalty?: number
  points?: number
  chests?: number
  [key: string]: unknown
}

export interface ClanScoring {
  metric?: 'points' | 'chests'
  date?: string
  days?: number
  threshold?: { success?: number; warning?: number }
}

/** Klan ayarlarındaki hedefler (ChestTracker'daki "requirement" alanı) */
export interface ClanRequirement {
  points?: string | number | null
  chests?: string | number | null
  [key: string]: unknown
}

export interface ClanSettings {
  id: string
  name: string
  status?: string
  lastScannedAt?: string
  cycleStartAt?: string
  settings?: {
    general?: {
      scoring?: ClanScoring
      [key: string]: unknown
    }
    /** API bunu dizi [{ points, chests }] olarak da döndürebilir */
    requirement?: ClanRequirement | ClanRequirement[]
    [key: string]: unknown
  }
}

/** ChestTracker linkinden paylaşım kodunu çıkarır */
export function extractShareCode(url: string): string | null {
  const m = /chesttracker\.com\/counts\/([A-Za-z0-9]+)/i.exec(url ?? '')
  return m ? m[1] : null
}

/** İsim karşılaştırması için Türkçe karakterleri sadeleştirip normalize eder */
export function normalizeName(value: string): string {
  return (value ?? '')
    .replace(/İ/g, 'I')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 'S')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'G')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'U')
    .replace(/ü/g, 'u')
    .replace(/Ö/g, 'O')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'C')
    .replace(/ç/g, 'c')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

async function apiGet<T>(path: string): Promise<T> {
  const attempt = async (): Promise<T> => {
    const res = await fetch(`${CHESTTRACKER_API}${path}`, {
      headers: { Accept: 'application/json' },
      // Aynı URL yeni haftada tekrar kullanılır; bayat tarayıcı önbelleği
      // eski döngünün verisini servis etmesin
      cache: 'no-store',
    })
    if (!res.ok) throw new Error(`chesttracker ${res.status}`)
    return (await res.json()) as T
  }
  try {
    return await attempt()
  } catch (first) {
    // Ağ / 429 / 5xx hatalarında ~1.5 sn bekleyip bir kez daha dene:
    // ChestTracker taraması birkaç saniye gecikebilir
    const retryable =
      first instanceof Error && /429|5\d\d|Failed to fetch|NetworkError/i.test(first.message)
    if (!retryable) throw first
    await new Promise((r) => setTimeout(r, 1500))
    return attempt()
  }
}

/** Ana endpoint'in yanıt şekli: { clan, window, counts } (2026-10 sonrası yeni yapı) */
export interface PublicChestResponse {
  clan?: ClanSettings
  window?: { start?: string; end?: string; duration?: number }
  /** Birden fazla pencere: [[...oyuncular...], ...] — ilk iç dizi güncel dönem */
  counts?: ChestPlayer[][] | ChestPlayer[]
}

/** Klan ayarlarını döner (ana endpoint'ten `clan` alanı; /settings 404 olduğu için) */
export async function fetchClanSettings(code: string): Promise<ClanSettings> {
  const data = await apiGet<PublicChestResponse>(`/v1/chests/public/${encodeURIComponent(code)}`)
  if (data?.clan) return data.clan
  // Eski davranışı koru: ayrı /settings ucu varsa oradan dön
  return apiGet<ClanSettings>(`/v1/chests/public/${encodeURIComponent(code)}/settings`)
}

/** Klan üyelerinin sandık verilerini döner (dönemin başlangıcı verilirse o dönem) */
export async function fetchPlayers(code: string, start?: string, end?: string): Promise<ChestPlayer[]> {
  const params = new URLSearchParams()
  if (start) params.set('start', start)
  if (end) params.set('end', end)
  const qs = params.toString()
  const data = await apiGet<PublicChestResponse | unknown[]>(
    `/v1/chests/public/${encodeURIComponent(code)}${qs ? `?${qs}` : ''}`,
  )
  // Yeni yapı: { clan, window, counts: [[...oyuncular...], ...] }
  if (!Array.isArray(data)) {
    const counts = (data as PublicChestResponse)?.counts
    if (Array.isArray(counts)) {
      // counts [[...]] (dizi içinde dizi) → ilk iç dizi güncel oyuncular
      if (counts.length > 0 && Array.isArray(counts[0])) return counts[0] as ChestPlayer[]
      // counts [...] (doğrudan oyuncu dizisi)
      return counts as ChestPlayer[]
    }
  }
  // Eski yapı: [[ ...oyuncular... ]] (dizi içinde dizi)
  if (Array.isArray(data) && Array.isArray(data[0])) return data[0] as ChestPlayer[]
  return []
}

/**
 * Mevcut ChestTracker döngüsünün tarih aralığını settings'ten hesaplar.
 * Döngü: cycleStartAt → cycleStartAt + scoring.days (ör. 20 Eyl 17:00 → 27 Eyl 17:00 UTC).
 * start/end VERİLMEZSE API tüm zamanların toplamını döner — bu yüzden aralık zorunludur.
 * settings gelmezse son `days` güne düşer.
 */
export function cycleRange(settings: ClanSettings | null): { start: string; end: string } {
  const days = Number(settings?.settings?.general?.scoring?.days) || 7
  const startMs = Date.parse(settings?.cycleStartAt ?? '')
  const start = Number.isFinite(startMs) ? startMs : Date.now() - days * 24 * 60 * 60 * 1000
  const end = start + days * 24 * 60 * 60 * 1000
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString() }
}

/**
 * cycleRange'un `back` dönem geriye kaydırılmış hali.
 * back=0 → güncel dönem, back=1 → bir önceki dönem (geçen hafta) vb.
 */
export function cycleRangeBack(settings: ClanSettings | null, back = 0): { start: string; end: string } {
  const cur = cycleRange(settings)
  if (back <= 0) return cur
  const days = Number(settings?.settings?.general?.scoring?.days) || 7
  const shiftMs = back * days * 24 * 60 * 60 * 1000
  const start = Date.parse(cur.start) - shiftMs
  const end = start + days * 24 * 60 * 60 * 1000
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString() }
}

/** Oyuncuyu isim veya takma ad (alias) eşleşmesiyle bulur */
export function findPlayer(players: ChestPlayer[], candidates: string[]): ChestPlayer | null {
  const wanted = candidates.map(normalizeName).filter(Boolean)
  if (wanted.length === 0) return null

  // 1) birebir isim
  for (const p of players) {
    const n = normalizeName(p.name)
    if (wanted.includes(n)) return p
  }
  // 2) takma adlar
  for (const p of players) {
    for (const a of p.aliases ?? []) {
      if (wanted.includes(normalizeName(a))) return p
    }
  }
  // 3) gevşek eşleşme (boşlukları kaldırıp karşılaştır)
  const squash = (s: string) => normalizeName(s).replace(/ /g, '')
  for (const p of players) {
    const n = squash(p.name)
    if (wanted.map(squash).includes(n)) return p
  }
  return null
}

/** Benzer isimleri öneri olarak döner */
export function suggestPlayers(players: ChestPlayer[], query: string, max = 8): ChestPlayer[] {
  const q = normalizeName(query)
  if (!q) return []
  const starts: ChestPlayer[] = []
  const contains: ChestPlayer[] = []
  for (const p of players) {
    const n = normalizeName(p.name)
    if (n.startsWith(q)) starts.push(p)
    else if (n.includes(q)) contains.push(p)
  }
  return [...starts, ...contains].slice(0, max)
}

/** Oyuncunun kategori bazlı sandık dağılımı (büyükten küçüğe) */
export function categoryBreakdown(player: ChestPlayer): { key: string; chests: number }[] {
  const skip = new Set(['name', 'aliases', 'joinedAt', 'createdAt', 'guardsLevel', 'penalty', 'points', 'chests'])
  return Object.keys(player)
    .filter((k) => !skip.has(k))
    .map((k) => ({ key: k, chests: Number((player[k] as ChestCategory)?.chests ?? 0) }))
    .filter((c) => c.chests > 0)
    .sort((a, b) => b.chests - a.chests)
}

/** Oyuncunun klan içi sıralaması (1 tabanlı) */
export function rankOf(players: ChestPlayer[], player: ChestPlayer, metric: 'points' | 'chests'): number {
  const value = (p: ChestPlayer) => Number((p[metric] as number | undefined) ?? 0)
  const sorted = [...players].sort((a, b) => value(b) - value(a))
  const idx = sorted.findIndex((p) => p.name === player.name)
  return idx < 0 ? 0 : idx + 1
}

/** Klan toplamı */
export function clanTotal(players: ChestPlayer[], metric: 'points' | 'chests'): number {
  return players.reduce((sum, p) => sum + Number((p[metric] as number | undefined) ?? 0), 0)
}

/* ---------- Hedef (progress) ---------- */

/** Klan hedefi okunamazsa kullanılacak varsayılan puan hedefi */
export const PROGRESS_FALLBACK_TARGET = 60000

/** Guard seviye anahtarı: 1 → "G1", 10 → "T9", geçersiz → null */
export function guardTargetKey(level: number | null | undefined): string | null {
  const n = Number(level)
  if (!Number.isFinite(n) || n <= 0) return null
  return n === 10 ? 'T9' : `G${n}`
}

/** Tüm guard seviye anahtarları: G1 … G9, T9 */
export const GUARD_TARGET_KEYS: string[] = [
  ...Array.from({ length: 9 }, (_, i) => `G${i + 1}`),
  'T9',
]

/** Guard seviyeye özel hedeflerin tutulduğu harita anahtarı (Firestore/settings) */
export const GUARD_TARGETS_SETTING_KEY = 'guardTargets'

/**
 * Belirli bir oyuncu için hedefi döndürür.
 * Önce guard seviyesine özel hedef (guardTargets[G1..T9]) kontrol edilir,
 * yoksa clan-wide requirement (points/chests), sonrada varsayılan hedef döner.
 */
export function progressTargetForPlayer(
  clan: ClanSettings | null,
  player: ChestPlayer | null | undefined,
  metric: 'points' | 'chests',
  guardTargets?: Record<string, number | string> | null,
): number {
  if (!metric || (metric !== 'points' && metric !== 'chests')) metric = 'points'

  // 1) Guard seviyesine özel hedef (parametre veya clan.settings üzerinden)
  if (player) {
    const key = guardTargetKey(player.guardsLevel)
    if (key) {
      const gt = guardTargets ?? (clan?.settings?.[GUARD_TARGETS_SETTING_KEY] as Record<string, unknown> | undefined)
      const val = gt?.[key]
      const num = Number(val)
      if (Number.isFinite(num) && num > 0) return num
    }
  }

  // 2) Clan-wide requirement (tek hedef tüm seviyelere uygulanır)
  const clanWide = progressTarget(clan, metric)
  if (clanWide > 0) return clanWide

  // 3) Varsayılan
  return metric === 'points' ? PROGRESS_FALLBACK_TARGET : 0
}

/** ChestTracker'ın "progress.percent" sütununun hedefi (requirement alanından) */
export function progressTarget(clan: ClanSettings | null, metric: 'points' | 'chests'): number {
  const reqRaw = clan?.settings?.requirement
  // API requirement alanını dizi [{...}] olarak da döndürebilir
  const req = Array.isArray(reqRaw) ? reqRaw[0] : reqRaw
  const raw = metric === 'chests' ? req?.chests : req?.points
  const num = Number(raw)
  if (Number.isFinite(num) && num > 0) return num
  return metric === 'points' ? PROGRESS_FALLBACK_TARGET : 0
}

/**
 * Oyuncunun hedefe göre tamamlanma yüzdesi.
 * ChestTracker %100 üstünü de gösterir (ör. %384) — kırpılmaz;
 * çubuk genişliği çizimde Math.min(100, pct) ile sınırlandırılır.
 */
export function progressPercent(player: ChestPlayer, target: number, metric: 'points' | 'chests'): number {
  if (!target || target <= 0) return 0
  const value = Number((player[metric] as number | undefined) ?? 0)
  return Math.max(0, Math.round((value / target) * 100))
}

export type ProgressLevel = 'danger' | 'warning' | 'success'

/**
 * ChestTracker renk eşikleri: scoring.threshold { success: 100, warning: 50 }
 * - pct >= success  → yeşil
 * - pct >= warning  → turuncu
 * - altı            → kırmızı
 */
export function progressLevel(pct: number, clan: ClanSettings | null): ProgressLevel {
  const th = clan?.settings?.general?.scoring?.threshold
  const success = Number(th?.success ?? 100)
  const warning = Number(th?.warning ?? 50)
  if (pct >= success) return 'success'
  if (pct >= warning) return 'warning'
  return 'danger'
}

/* ---------- Muhafız (Guard) seviye matrisi ---------- */

/** ChestTracker'da 10 = T9 (Titan), 1–9 = G1…G9 */
export const GUARD_T9_LEVEL = 10

/** Seviye sayısını etikete çevirir: 1 → "G1", 10 → "T9", diğer → "—" */
export function guardLabel(level: number | null | undefined): string {
  const n = Number(level)
  if (!Number.isFinite(n) || n <= 0) return '—'
  return n === GUARD_T9_LEVEL ? 'T9' : `G${n}`
}

/** Matrisin satır sırası: G1, G2, … G9, T9 */
export const GUARD_MATRIX_ROWS: string[] = [
  ...Array.from({ length: 9 }, (_, i) => `G${i + 1}`),
  'T9',
]

export interface GuardMatrixRow {
  /** "G1" … "T9" */
  key: string
  /** ChestTracker seviye değeri (T9 için 10) */
  level: number
  /** Bu seviyedeki üye sayısı */
  count: number
  /** O seviyedeki üye isimleri (alfabetik) */
  members: string[]
}

/**
 * Klana aktif katılımış üye: joinedAt doluysa aktif,
 * boş/null/çıkış yapılmış olanlar pasif sayılır ve matristen/tablolardan çıkarılır.
 */
export function isActivePlayer(p: ChestPlayer): boolean {
  return Boolean(p.joinedAt?.trim())
}

/**
 * Üyeleri guard seviyesine göre sayar: kaç G1, kaç G2, kaç T9 …
 * Pasif üyeler (joinedAt yok) ve seviyesi bozuk/0 olan üyeler hiçbir satıra girmez.
 */
export function guardMatrix(players: ChestPlayer[]): GuardMatrixRow[] {
  const buckets = new Map<number, string[]>()
  for (const p of players) {
    if (!isActivePlayer(p)) continue
    const lvl = Number(p.guardsLevel)
    if (!Number.isFinite(lvl) || lvl <= 0) continue
    const list = buckets.get(lvl) ?? []
    list.push(p.name)
    buckets.set(lvl, list)
  }
  return GUARD_MATRIX_ROWS.map((key, i) => {
    const level = i + 1 // G1 → 1 … G9 → 9, T9 → 10
    const members = (buckets.get(level) ?? []).sort((a, b) => a.localeCompare(b))
    return { key, level, count: members.length, members }
  })
}

/** 8.000 → "8K", 1.250.000 → "1.3M" gibi kısa gösterim (ChestTracker'daki gibi) */
export function shortNumber(value: number): string {
  const n = Number(value) || 0
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 1_000) return `${Math.round(n / 1000)}K`
  return String(n)
}
