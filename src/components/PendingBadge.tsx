import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { collection, query, where, onSnapshot } from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'

// Lider/Kıdemli/Admin için: onay bekleyen üye sayısını gösteren rozet
export default function PendingBadge() {
  const { t } = useTranslation()
  const { isManager } = useAuth()
  const [count, setCount] = useState(0)

  useEffect(() => {
    if (!isManager) return
    const q = query(collection(db, 'users'), where('status', '==', 'pending'))
    return onSnapshot(q, (snap) => setCount(snap.size))
  }, [isManager])

  if (!isManager || count === 0) return null

  return (
    <Link to="/admin" className="pending-badge" title={t('admin.pendingUsers')}>
      🛡️
      <span className="badge-count">{count}</span>
    </Link>
  )
}
