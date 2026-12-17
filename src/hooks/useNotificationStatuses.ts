import { useEffect, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'

// Her kullanıcının kaç cihazında bildirim açık → Record<uid, cihaz sayısı>
// (0 = hiçbir cihazda açık değil)
export function useNotificationStatuses(uids: string[]): Record<string, number> {
  const [map, setMap] = useState<Record<string, number>>({})
  const key = uids.join(',')

  useEffect(() => {
    const list = key ? key.split(',') : []
    const unsubs: Array<() => void> = []
    list.forEach((uid) => {
      const unsub = onSnapshot(
        collection(db, 'users', uid, 'tokens'),
        (snap) => {
          setMap((prev) => ({ ...prev, [uid]: snap.size }))
        },
        () => setMap((prev) => ({ ...prev, [uid]: 0 })),
      )
      unsubs.push(unsub)
    })
    return () => unsubs.forEach((u) => u())
  }, [key])

  return map
}
