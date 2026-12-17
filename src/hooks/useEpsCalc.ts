import { useEffect, useSyncExternalStore } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import {
  calcEpsLocal,
  deriveEpsCalib,
  epsConfigKey,
  epsExactSample,
  type EpsCalib,
  type EpsItem,
  type EpsValues,
} from '../lib/epsLocalCalc'
import { EPS_DEFAULT_CALIB } from '../lib/epsDefaultCalib'

// Epic Stack (k122.net/eps — calc2) için tek durum deposu.
// İki ayrı arayüz AYNI durumu paylaşır (Calc sayfasındaki ⚔️ ve ⚡ sekmeleri):
//  • ⚔️ k122.net (canlı) : her zaman vekil servise gider, hata olursa kendi hatasını gösterir.
//  • ⚡ Yerel            : ASLA ağa gitmez; daha önce türetilmiş grup bütçelerini kullanır.
// Girdiler + kalibrasyon calc/{uid} altında saklanır (kullanıcının kendi belgesi).

export type { EpsCalib, EpsItem, EpsValues }

/** configKey → o yapılandırma için birikmiş Leadership örnekleri */
export type EpsCalibMap = Record<string, EpsCalib[]>

export const EPS_DEFAULTS: EpsValues = {
  g: '1',
  gt: '1',
  s: '1',
  st: '1',
  m: '3',
  mt: '1',
  l: '',
}

const SAVE_DELAY = 800
const MAX_SAMPLES = 6
const MAX_CONFIGS = 30

interface EpsState {
  uid: string | null
  values: EpsValues
  loaded: boolean
  items: EpsItem[] | null
  sourceUrl: string
  calculating: boolean
  /** items yerel motor tarafından mı üretildi */
  local: boolean
  /** gösterilecek hata/Not metni için i18n anahtarı */
  error: string | null
  info: string | null
  calib: EpsCalibMap
}

let state: EpsState = {
  uid: null,
  values: EPS_DEFAULTS,
  loaded: false,
  items: null,
  sourceUrl: '',
  calculating: false,
  local: false,
  error: null,
  info: null,
  calib: {},
}

const listeners = new Set<() => void>()

function set(patch: Partial<EpsState>) {
  state = { ...state, ...patch }
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function getSnapshot() {
  return state
}

/** Yeni örneği listeye birleştirir (aynı L güncellenir, en yeni MAX_SAMPLES örnek tutulur). */
function mergeSample(list: EpsCalib[], sample: EpsCalib): EpsCalib[] {
  return [...list.filter((s) => s.l !== sample.l), sample].slice(-MAX_SAMPLES)
}

/**
 * Kalibrasyonu günceller: kullanılan yapılandırmayı en alta taşır (LRU) ve
 * MAX_CONFIGS / MAX_SAMPLES üzerindekileri kırpar — Firestore belge sınırı (1 MB) için.
 */
function bumpCalib(prev: EpsCalibMap, key: string, sample: EpsCalib): EpsCalibMap {
  const next: EpsCalibMap = {}
  for (const [k, v] of Object.entries(prev)) if (k !== key) next[k] = v
  next[key] = mergeSample(prev[key] ?? [], sample)
  const keys = Object.keys(next)
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_CONFIGS))) delete next[k]
  return next
}

/** Aynı yapılandırmada bilinen en fazla örnek (yerleşik + kullanıcı birleşimi). */
const MAX_SAMPLES_EFF = 12

/**
 * O yapılandırma için L bazlı hazır örnekler: önce YERLEŞİK paket
 * (src/lib/epsDefaultCalib.ts, eps_data'dan üretilir), üstüne kullanıcının kendi
 * örnekleri. Aynı L'de kullanıcının örneği kazanır. ⚡ sekme bununla çalışır —
 * kullanıcının önceden k122.net'den hesap yapmasına gerek yoktur.
 */
function effSamples(v: EpsValues): EpsCalib[] {
  const base = EPS_DEFAULT_CALIB[epsConfigKey(v)]
  const own = state.calib[epsConfigKey(v)]
  if (!own || own.length === 0) return base ?? []
  const byL = new Map<number, EpsCalib>()
  for (const s of base ?? []) byL.set(s.l, s)
  for (const s of own) byL.set(s.l, s)
  return [...byL.values()].sort((a, b) => a.l - b.l).slice(-MAX_SAMPLES_EFF)
}

let saveTimer: number | null = null

function saveValues(uid: string, values: EpsValues) {
  setDoc(doc(db, 'calc', uid), { epsValues: values, updatedAt: Date.now() }, { merge: true }).catch(() => {})
}

function scheduleSave() {
  const uid = state.uid
  if (!uid) return
  if (saveTimer) window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveTimer = null
    saveValues(uid, state.values)
  }, SAVE_DELAY)
}

function flushSave() {
  const uid = state.uid
  if (!uid) return
  if (saveTimer) window.clearTimeout(saveTimer)
  saveTimer = null
  saveValues(uid, state.values)
}

/** Kayıtlı girdileri ve birikmiş kalibrasyonu bir kez yükler (uid başına). */
const hydrated = new Set<string>()

export function epsLoad(uid: string | null) {
  if (!uid || hydrated.has(uid)) return
  hydrated.add(uid)
  set({
    uid,
    loaded: false,
    values: EPS_DEFAULTS,
    items: null,
    sourceUrl: '',
    local: false,
    error: null,
    info: null,
    calib: {},
  })
  getDoc(doc(db, 'calc', uid))
    .then((snap) => {
      const d = (snap.exists() ? snap.data() : {}) as { epsValues?: EpsValues; epsCalib?: EpsCalibMap }
      set({
        uid,
        values: d.epsValues && typeof d.epsValues === 'object' ? { ...EPS_DEFAULTS, ...d.epsValues } : state.values,
        calib: d.epsCalib && typeof d.epsCalib === 'object' ? d.epsCalib : state.calib,
        loaded: true,
        error: null,
      })
    })
    .catch(() => set({ uid, loaded: true }))
}

/** Alan değeri değiştirir; hata/not metinlerini temizler, kaydı zamanlar. */
export function epsSetValue(name: string, val: string) {
  set({ values: { ...state.values, [name]: val }, error: null, info: null })
  scheduleSave()
}

/** YEREL hesaplama — ağa gitmez. Örnek yoksa hata anahtarı koyar ve false döner. */
export function epsCalcLocal(): boolean {
  const l = Number(state.values.l)
  if (!Number.isFinite(l) || l <= 0) {
    set({ error: 'eps.needLeadership' })
    return false
  }
  const exact = epsExactSample(effSamples(state.values), l)
  if (!exact) {
    set({ error: 'eps.needCalib' })
    return false
  }
  set({ items: calcEpsLocal(state.values, exact), local: true, error: null, info: null, calculating: false })
  return true
}

/** k122.net (vekil servis) üzerinden hesaplama — her zaman ağa gider. */
export async function epsCalcRemote(): Promise<void> {
  const uid = state.uid
  if (!uid) return
  const l = Number(state.values.l)
  if (!Number.isFinite(l) || l <= 0) {
    set({ error: 'eps.needLeadership' })
    return
  }
  set({ calculating: true, error: null, info: null })
  try {
    flushSave()
    const fn = httpsCallable<{ values: EpsValues }, { items: EpsItem[]; url: string }>(functions, 'calcEps')
    const res = await fn({ values: state.values })
    set({ items: res.data.items, sourceUrl: res.data.url, local: false, calculating: false })

    const sample = deriveEpsCalib(res.data.items, l)
    if (sample) {
      const next = bumpCalib(state.calib, epsConfigKey(state.values), sample)
      set({ calib: next, info: 'eps.calibSaved' })
      setDoc(doc(db, 'calc', uid), { epsCalib: next, updatedAt: Date.now() }, { merge: true }).catch(() => {})
    }
  } catch {
    set({ calculating: false, error: 'eps.error', items: null })
  }
}

/** Sonucu temizler. */
export function epsResetResult() {
  set({ items: null, sourceUrl: '', local: false, error: null, info: null })
}

/**
 * Calc sayfasındaki iki Epic Stack sekmesinin ortak durumu.
 * useSyncExternalStore sayesinde sekmeler arasında geçiş yapılırken değerler kaybolmaz.
 */
export function useEpsCalc() {
  const { fbUser } = useAuth()
  const uid = fbUser?.uid ?? null
  const s = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    epsLoad(uid)
  }, [uid])

  return {
    uid,
    values: s.values,
    loaded: s.loaded,
    items: s.items,
    sourceUrl: s.sourceUrl,
    calculating: s.calculating,
    local: s.local,
    error: s.error,
    info: s.info,
    calib: s.calib,
    configKey: epsConfigKey(s.values),
    samples: effSamples(s.values),
    setValue: epsSetValue,
    calcLocal: epsCalcLocal,
    calcRemote: epsCalcRemote,
    resetResult: epsResetResult,
  }
}

