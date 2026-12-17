import { useCallback, useEffect, useRef, useState } from 'react'
import { doc, getDoc, setDoc } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import { DEFAULT_VALUES, sanitizeValues, type Values } from '../lib/epicFields'

// Sonuç satırı — kaynaktaki <span class="even|odd|meta|gap"> yapısıyla aynı
export interface EpicLine {
  cls: string
  text: string
}

interface CalcEpicResult {
  lines: EpicLine[]
  url: string
}

const SAVE_DELAY = 800 // alan değişikliğinden sonra Firestore'a yazma gecikmesi

// 3 kayıt slotu — kullanıcı 3 farklı birlik/ayar kombinasyonunu saklayıp
// aralarında geçiş yaparak aynı hesaplama sayfasını kullanır.
export type SlotKey = '1' | '2' | '3'
export type SlotPresets = Record<SlotKey, Values>

const SLOTS: SlotKey[] = ['1', '2', '3']

function emptyPresets(): SlotPresets {
  return {
    '1': { ...DEFAULT_VALUES },
    '2': { ...DEFAULT_VALUES },
    '3': { ...DEFAULT_VALUES },
  }
}

// Epic hesaplama formu: calc/{uid} belgesinden kayıtlı değerleri yükler,
// değiştikçe (debounce) kaydeder ve calcEpic Cloud Function'ını çağırır.
export function useEpicCalc() {
  const { fbUser } = useAuth()
  const uid = fbUser?.uid ?? null

  const [values, setValues] = useState<Values>(DEFAULT_VALUES)
  const [presets, setPresets] = useState<SlotPresets>(emptyPresets)
  const [activeSlot, setActiveSlot] = useState<SlotKey>('1')
  const [loaded, setLoaded] = useState(false)
  const [savedAt, setSavedAt] = useState(0)
  const [result, setResult] = useState<EpicLine[] | null>(null)
  const [sourceUrl, setSourceUrl] = useState('')
  const [calculating, setCalculating] = useState(false)
  const [error, setError] = useState(false)
  const saveTimer = useRef<number | null>(null)
  // Slot değişiminde/kayıtta güncel slot verisini senkron tutmak için
  const presetsRef = useRef<SlotPresets>(emptyPresets())

  // Kayıtlı form verisini yükle (yoksa varsayılanlarla başla)
  useEffect(() => {
    if (!uid) return
    let alive = true
    setLoaded(false)
    getDoc(doc(db, 'calc', uid))
      .then((snap) => {
        if (!alive) return
        const data = (snap.exists() ? snap.data() : {}) as {
          values?: Values
          presets?: Partial<SlotPresets>
          activeSlot?: string
          updatedAt?: number
        }
        const next = emptyPresets()
        if (data.presets && typeof data.presets === 'object') {
          for (const s of SLOTS) {
            const p = data.presets[s]
            if (p && typeof p === 'object') next[s] = { ...DEFAULT_VALUES, ...p }
          }
        } else if (data.values && typeof data.values === 'object') {
          // Eski kayıt: tek değer kümesi 1. slota taşınır
          next['1'] = { ...DEFAULT_VALUES, ...data.values }
        }
        const slot: SlotKey = SLOTS.includes(data.activeSlot as SlotKey)
          ? (data.activeSlot as SlotKey)
          : '1'
        presetsRef.current = next
        setPresets(next)
        setActiveSlot(slot)
        setValues({ ...next[slot] })
        setSavedAt(data.updatedAt ?? 0)
        setLoaded(true)
      })
      .catch(() => alive && setLoaded(true))
    return () => {
      alive = false
    }
  }, [uid])

  // Firestore'a yaz (values + tüm slotlar + aktif slot)
  const persist = useCallback(
    async (slot: SlotKey, nextValues: Values) => {
      if (!uid) return
      presetsRef.current = { ...presetsRef.current, [slot]: nextValues }
      setPresets(presetsRef.current)
      try {
        await setDoc(
          doc(db, 'calc', uid),
          {
            values: nextValues,
            presets: presetsRef.current,
            activeSlot: slot,
            updatedAt: Date.now(),
          },
          { merge: true },
        )
        setSavedAt(Date.now())
      } catch {
        /* çevrimdışı olabilir; bir sonraki değişiklikte tekrar denenir */
      }
    },
    [uid],
  )

  // Değişiklikleri debounce ile kaydet (aktif slotun verisi)
  useEffect(() => {
    if (!uid || !loaded) return
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      void persist(activeSlot, values)
    }, SAVE_DELAY)
    return () => {
      if (saveTimer.current) window.clearTimeout(saveTimer.current)
    }
  }, [values, activeSlot, uid, loaded, persist])

  const setValue = useCallback((name: string, val: string) => {
    setValues((v) => ({ ...v, [name]: val }))
  }, [])

  // Slot değiştir: mevcut slotu kaydet, seçilen slotun değerlerini yükle
  const selectSlot = useCallback(
    (slot: SlotKey) => {
      if (slot === activeSlot) return
      const target = { ...DEFAULT_VALUES, ...presetsRef.current[slot] }
      presetsRef.current = { ...presetsRef.current, [activeSlot]: values }
      setActiveSlot(slot)
      setValues(target)
      setResult(null)
      setSourceUrl('')
      setError(false)
      void persist(slot, target)
    },
    [activeSlot, values, persist],
  )

  // Yalnızca hedef slotu yaz (kopyalama) — aktif slot ve form değerleri korunur
  const persistSlotOnly = useCallback(
    async (slot: SlotKey, nextValues: Values) => {
      if (!uid) return
      presetsRef.current = { ...presetsRef.current, [slot]: nextValues }
      setPresets(presetsRef.current)
      try {
        await setDoc(
          doc(db, 'calc', uid),
          { presets: presetsRef.current, updatedAt: Date.now() },
          { merge: true },
        )
      } catch {
        /* çevrimdışı olabilir */
      }
    },
    [uid],
  )

  // Aktif slottaki ayarları başka bir slota kopyala ("1. slottakini 2/3'te kullan")
  const copySlot = useCallback(
    (to: SlotKey) => {
      if (to === activeSlot) return
      void persistSlotOnly(to, { ...DEFAULT_VALUES, ...values })
    },
    [activeSlot, values, persistSlotOnly],
  )
  const calculate = useCallback(async () => {
    if (!uid) return
    setCalculating(true)
    setError(false)
    try {
      const fn = httpsCallable<{ values: Values }, CalcEpicResult>(functions, 'calcEpic')
      const payload = sanitizeValues(values)
      // Slot kaydı da submit edilen (temizlenmiş) veriyle güncellenir
      void persist(activeSlot, payload)
      const res = await fn({ values: payload })
      setResult(res.data.lines)
      setSourceUrl(res.data.url)
    } catch {
      setError(true)
      setResult(null)
    } finally {
      setCalculating(false)
    }
  }, [values, uid, activeSlot, persist])

  const clear = useCallback(() => {
    setValues({ ...DEFAULT_VALUES })
    void persist(activeSlot, { ...DEFAULT_VALUES })
    setResult(null)
    setSourceUrl('')
    setError(false)
  }, [activeSlot, persist])

  return {
    values,
    setValue,
    setValues,
    presets,
    activeSlot,
    selectSlot,
    copySlot,
    loaded,
    savedAt,
    result,
    sourceUrl,
    calculating,
    error,
    calculate,
    clear,
  }
}
