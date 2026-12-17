import { useEffect, useState } from 'react'
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'

/**
 * Header'daki 💬 ikonu için: kullanıcının sohbeti en son görmesinden (chatSeenAt)
 * sonra gelen, başkası tarafından yazılmış mesaj sayısı. Kullanıcı sohbeti açıp
 * kapattığında chatSeenAt güncellenir ve sayaç düşer.
 */
export function useUnseenChatCount(): number {
  const { profile } = useAuth()
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (!profile || profile.status !== 'active') {
      setCount(0)
      return
    }
    const seen = profile.chatSeenAt ?? 0
    const q = query(collection(db, 'messages'), where('createdAt', '>', seen), limit(50))
    return onSnapshot(
      q,
      (snap) => {
        let c = 0
        snap.forEach((d) => {
          if (d.data().authorUid !== profile.uid) c++
        })
        setCount(c)
      },
      () => setCount(0),
    )
  }, [profile?.uid, profile?.chatSeenAt, profile?.status])

  return count
}
