import { useEffect, useState } from 'react'
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'

/**
 * Header'daki 📢 ikonu için: kullanıcının duyuruları en son görmesinden
 * (announcementsSeenAt) sonra yayınlanan duyuru sayısı.
 * Duyurular sayfası açıldığında announcementsSeenAt güncellenir ve sayaç sıfırlanır.
 */
export function useUnseenAnnouncementCount(): number {
  const { profile } = useAuth()
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (!profile || profile.status !== 'active') {
      setCount(0)
      return
    }
    const seen = profile.announcementsSeenAt ?? 0
    const q = query(collection(db, 'announcements'), where('createdAt', '>', seen), limit(50))
    return onSnapshot(
      q,
      (snap) => setCount(snap.size),
      () => setCount(0),
    )
  }, [profile?.uid, profile?.announcementsSeenAt, profile?.status])

  return count
}
