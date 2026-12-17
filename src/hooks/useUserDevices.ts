import { useEffect, useState } from 'react'
import { collection, onSnapshot, deleteDoc, doc } from 'firebase/firestore'
import { db } from '../lib/firebase'

export interface DeviceInfo {
  id: string // token (doküman id)
  platform: string
  createdAt: number
  current: boolean // bu cihaz mı?
}

/**
 * Kullanıcının bildirim açık cihazlarını gerçek zamanlı listeler.
 * `currentDeviceToken` localStorage'dan okunur — listedeki hangi satırın
 * bu cihaza ait olduğu işaretlenir.
 */
export function useUserDevices(uid: string | undefined): DeviceInfo[] {
  const [devices, setDevices] = useState<DeviceInfo[]>([])

  useEffect(() => {
    if (!uid) {
      setDevices([])
      return
    }
    let current: string | null = null
    try {
      current = localStorage.getItem('par-fcm-token')
    } catch {
      /* localStorage yok */
    }
    const unsub = onSnapshot(
      collection(db, 'users', uid, 'tokens'),
      (snap) => {
        const list: DeviceInfo[] = snap.docs.map((d) => ({
          id: d.id,
          platform: String(d.data().platform ?? ''),
          createdAt: Number(d.data().createdAt ?? 0),
          current: d.id === current,
        }))
        list.sort((a, b) => b.createdAt - a.createdAt)
        setDevices(list)
      },
      () => setDevices([]),
    )
    return unsub
  }, [uid])

  return devices
}

/** Cihazın token kaydını siler (bildirim o cihazda kapanır) */
export async function removeDevice(uid: string, tokenId: string): Promise<void> {
  await deleteDoc(doc(db, 'users', uid, 'tokens', tokenId))
}
