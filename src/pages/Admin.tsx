import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  collection,
  query,
  orderBy,
  onSnapshot,
  updateDoc,
  deleteDoc,
  doc,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import { useNotificationStatuses } from '../hooks/useNotificationStatuses'
import type { UserProfile } from '../types'

// Admin rolü sabittir ve arayüzden atanamaz
const ASSIGNABLE_ROLES = ['lider', 'kidemli', 'uye'] as const
type AssignableRole = (typeof ASSIGNABLE_ROLES)[number]

export default function Admin() {
  const { t, i18n } = useTranslation()
  const { isManager, isLider, isAdmin, myRole } = useAuth()
  const [users, setUsers] = useState<UserProfile[]>([])
  const [search, setSearch] = useState('')
  const notifMap = useNotificationStatuses(users.map((u) => u.uid))

  useEffect(() => {
    const q = query(collection(db, 'users'), orderBy('createdAt', 'asc'))
    return onSnapshot(q, (snap) => {
      setUsers(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) })))
    })
  }, [])

  if (!isManager) {
    return (
      <div className="page">
        <p className="empty-msg">{t('admin.noPermission')}</p>
      </div>
    )
  }

  // Arama filtresi: isim ve rol (e-posta gizlilik gereği gösterilmez/aranmaz)
  const q = search.trim().toLowerCase()
  const match = (u: UserProfile) => {
    if (!q) return true
    return (
      (u.displayName ?? '').toLowerCase().includes(q) ||
      u.role.includes(q) ||
      t(`roles.${u.role}`).toLowerCase().includes(q)
    )
  }

  const pending = users.filter((u) => u.status === 'pending' && match(u))
  const active = users.filter((u) => u.status === 'active' && match(u))
  const blocked = users.filter((u) => u.status === 'blocked' && match(u))

  async function setUser(uid: string, data: Partial<UserProfile>, confirmMsg?: string) {
    if (confirmMsg && !confirm(confirmMsg)) return
    await updateDoc(doc(db, 'users', uid), data)
  }

  async function removeUser(uid: string, name: string) {
    if (!confirm(t('admin.confirmDelete', { name }))) return
    await deleteDoc(doc(db, 'users', uid))
  }

  // Liste satırı görünümü (masaüstünde çok kolonlu, mobilde alt alta)
  const renderRow = (u: UserProfile) => {
    const effectiveRole = u.role === 'admin' ? 'admin' : u.role
    const name = u.displayName
    // Hiyerarşi: Lider başka bir Lider'i değiştiremez/silemez (yalnızca admin)
    const targetProtected = effectiveRole === 'admin' || (effectiveRole === 'lider' && !isAdmin)
    // Rol atama: admin → Lider/Kıdemli/Üye, lider → yalnız Kıdemli/Üye (kıdemli hiç atayamaz)
    const assignable: AssignableRole[] = isAdmin
      ? [...ASSIGNABLE_ROLES]
      : isLider
        ? ['kidemli', 'uye']
        : []
    const canAssign = assignable.length > 0 && u.status === 'active' && !targetProtected
    const canDelete = isLider && !targetProtected
    return (
      <tr key={u.uid}>
        <td className="member-name" data-label={t('members.name')}>
          {u.displayName}
        </td>
        <td data-label={t('members.role')}>
          <span className={`badge role-${effectiveRole}`}>{t(`roles.${effectiveRole}`)}</span>
        </td>
        <td className="uc-date" data-label={t('members.joined')}>
          {u.createdAt
            ? new Date(u.createdAt).toLocaleDateString(i18n.language, {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })
            : '—'}
        </td>
        <td className="col-notif" data-label={t('notif.title')}>
          <span className="notif-icons">
            <span
              title={
                notifMap[u.uid]
                  ? t('notif.devices', { count: notifMap[u.uid] })
                  : t('notif.enable')
              }
            >
              {notifMap[u.uid] ? `🔔${notifMap[u.uid] > 1 ? notifMap[u.uid] : ''}` : '🔕'}
            </span>
            {/* E-posta bildirimi: 📧 açık / 📭 kapalı */}
            <span
              className={`mail-state ${u.emailNotify?.enabled === true ? 'mail-on' : 'mail-off'}`}
              title={u.emailNotify?.enabled === true ? t('notif.mailOn') : t('notif.mailOff')}
            >
              {u.emailNotify?.enabled === true ? '📧' : '📭'}
            </span>
          </span>
        </td>
        <td className="row-actions-cell" data-label="">
          <span className="row-actions">
            {/* Durum işlemleri: Onayla / Reddet / Engelle / Engeli Kaldır / Sil */}
            <span className="action-group group-status">
              {u.status === 'pending' && (
                <>
                  <button className="btn btn-small btn-gold" onClick={() => setUser(u.uid, { status: 'active' })}>
                    ✔ {t('admin.approve')}
                  </button>
                  <button
                    className="btn btn-small btn-danger"
                    onClick={() => setUser(u.uid, { status: 'blocked' }, t('admin.confirmReject', { name }))}
                  >
                    ✖ {t('admin.reject')}
                  </button>
                </>
              )}
              {u.status === 'active' && effectiveRole !== 'admin' && !targetProtected && (
                <button
                  className="btn btn-small btn-danger"
                  onClick={() => setUser(u.uid, { status: 'blocked' }, t('admin.confirmBlock', { name }))}
                >
                  {t('admin.block')}
                </button>
              )}
              {u.status === 'blocked' && (
                <button
                  className="btn btn-small btn-ghost"
                  onClick={() => setUser(u.uid, { status: 'active' }, t('admin.confirmUnblock', { name }))}
                >
                  {t('admin.unblock')}
                </button>
              )}
              {canDelete && (
                <button className="btn btn-small btn-danger" onClick={() => removeUser(u.uid, name)}>
                  🗑 {t('admin.delete')}
                </button>
              )}
            </span>
            {/* Rol atamaları: ayrı grup (mobilde kendi sütununda) */}
            {canAssign && assignable.filter((r) => r !== effectiveRole).length > 0 && (
              <span className="action-group group-roles">
                {assignable
                  .filter((r) => r !== effectiveRole)
                  .map((r) => (
                    <button
                      key={r}
                      className="btn btn-small btn-ghost"
                      onClick={() =>
                        setUser(u.uid, { role: r }, t('admin.confirmRole', { name, role: t(`roles.${r}`) }))
                      }
                    >
                      → {t(`roles.${r}`)}
                    </button>
                  ))}
              </span>
            )}
          </span>
        </td>
      </tr>
    )
  }

  const renderList = (list: UserProfile[], emptyMsg: string) =>
    list.length === 0 ? (
      <p className="empty-msg">{emptyMsg}</p>
    ) : (
      <div className="table-scroll">
        <table className="data-table admin-table">
          <thead>
            <tr>
              <th>{t('members.name')}</th>
              <th>{t('members.role')}</th>
              <th>{t('members.joined')}</th>
              <th>🔔 📧</th>
              <th />
            </tr>
          </thead>
          <tbody>{list.map(renderRow)}</tbody>
        </table>
      </div>
    )

  return (
    <div className="page">
      <div className="section-head">
        <h1>{t('admin.title')}</h1>
        {myRole === 'admin' && <span className="admin-note">{t('roles.admin')}</span>}
      </div>

      <input
        className="admin-search"
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder={t('admin.search')}
      />

      <section className="section">
        <h2>
          {t('admin.pendingUsers')} ({pending.length})
        </h2>
        {renderList(pending, t('admin.emptyPending'))}
      </section>

      <section className="section">
        <h2>
          {t('admin.allUsers')} ({active.length})
        </h2>
        {renderList(active, t('admin.emptyPending'))}
      </section>

      {blocked.length > 0 && (
        <section className="section">
          <h2>
            {t('admin.rejected')} ({blocked.length})
          </h2>
          {renderList(blocked, t('admin.emptyPending'))}
        </section>
      )}
    </div>
  )
}
