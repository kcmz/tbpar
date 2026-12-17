import { useEffect, useState } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../lib/firebase'

// Etkinlik takvimi — Firestore 'events/schedule' doc'u.
// Cloud Function (syncEvents) totalcalculator.org/events.php verisini parse edip
// her etkinlik için mutlak nextStart timestamp'i ile buraya yazar.
export interface EventItem {
  name: string
  nextStart: number // epoch ms — mutlak başlangıç
}

export interface EventCategory {
  key: string // monthly | biweekly | weekly | mini | summon
  title: string
  current: string | null
  items: EventItem[]
}

export interface EventSchedule {
  fetchedAt: number
  source: string
  categories: EventCategory[]
}

const STALE_MS = 24 * 60 * 60 * 1000 // 24 saat sonra yeniden senkronize et

export function useEvents() {
  const [schedule, setSchedule] = useState<EventSchedule | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    let syncTried = false
    const unsub = onSnapshot(
      doc(db, 'events', 'schedule'),
      (snap) => {
        const data = snap.exists() ? (snap.data() as EventSchedule) : null
        if (data && Array.isArray(data.categories) && data.categories.length > 0) {
          setSchedule(data)
          setError(false)
        }
        setLoading(false)
        // Veri yoksa veya eskiyse sunucudan tazele (lazy — tarayıcı doğrudan fetch yapamaz, CORS)
        if (!syncTried && (!data?.fetchedAt || Date.now() - data.fetchedAt > STALE_MS)) {
          syncTried = true
          httpsCallable(functions, 'syncEvents')()
            .then(() => setError(false))
            .catch(() => {
              if (!data) setError(true)
            })
        }
      },
      () => {
        setLoading(false)
        setError(true)
      },
    )
    return unsub
  }, [])

  return { schedule, loading, error }
}

// Kalan süreyi "2g 08:41:15" biçiminde gösterir (gün kısa etiketi i18n'den gelir)
export function formatRemaining(ms: number, dayShort: string): string {
  if (!Number.isFinite(ms) || ms <= 0) return '00:00:00'
  const total = Math.floor(ms / 1000)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const p = (n: number) => String(n).padStart(2, '0')
  const clock = `${p(hours)}:${p(minutes)}:${p(seconds)}`
  return days > 0 ? `${days}${dayShort} ${clock}` : clock
}

// En yakın başlayacak etkinlik (tüm kategorilerden en küçük nextStart)
export function nearestEvent(schedule: EventSchedule | null): EventItem | null {
  if (!schedule) return null
  const now = Date.now()
  let best: EventItem | null = null
  for (const cat of schedule.categories) {
    for (const item of cat.items) {
      if (item.nextStart < now) continue // başlangıcı geçmiş (bir sonraki döngüye kadar)
      if (!best || item.nextStart < best.nextStart) best = item
    }
  }
  return best
}