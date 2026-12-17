import { useEffect, useState, useMemo } from 'react'
import { collection, query, where, onSnapshot, getDocs, getDoc, doc } from 'firebase/firestore'
import { db } from '../lib/firebase'
import {
  DEFAULT_SHARE_CODE,
  extractShareCode,
  fetchClanSettings,
  fetchPlayers,
  cycleRange,
  findPlayer,
  isActivePlayer,
  type ChestPlayer,
  type ClanSettings,
} from '../lib/chesttracker'
import type { UserProfile } from '../types'

export interface RosterMember {
  /** ChestTracker oyuncusu (null = sitede kayıtlı ama ChestTracker'da yok → klandan ayrılmış) */
  player: ChestPlayer | null
  /** Eşleşen site üyesi (null = sitede üye değil) */
  siteUser: UserProfile | null
}

/** ChestTracker paylaşım kodunu çözer: ayarlar → linkler → varsayılan */
async function resolveShareCode(): Promise<string> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'chesttracker'))
    if (snap.exists()) {
      const code = extractShareCode(String((snap.data() as { url?: string }).url ?? ''))
      if (code) return code
    }
  } catch {
    /* izin yok — sıradaki kaynağa düş */
  }
  try {
    const snap = await getDocs(collection(db, 'links'))
    for (const d of snap.docs) {
      const code = extractShareCode(String((d.data() as { url?: string }).url ?? ''))
      if (code) return code
    }
  } catch {
    /* izin yok — varsayılan koda düş */
  }
  return DEFAULT_SHARE_CODE
}

/**
 * Klan kadrosunu tek kaynaktan birleştirir:
 * - ChestTracker gerçek zamanlı oyuncu listesi (guard seviye + puan)
 * - Site üyeleri (kim sitede kayıtlı)
 * Sonuç: her oyuncu için site üyeliği bilgisi.
 */
export function useClanRoster() {
  const [players, setPlayers] = useState<ChestPlayer[]>([])
  const [users, setUsers] = useState<UserProfile[]>([])
  const [clan, setClan] = useState<ClanSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Site üyeleri (aktif)
  useEffect(() => {
    const q = query(collection(db, 'users'), where('status', '==', 'active'))
    return onSnapshot(q, (snap) => {
      setUsers(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) })))
    })
  }, [])

  // ChestTracker oyuncuları
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const code = await resolveShareCode()
        const settings = await fetchClanSettings(code).catch(() => null)
        if (cancelled) return
        setClan(settings)
        const range = cycleRange(settings)
        const list = await fetchPlayers(code, range.start, range.end)
        if (cancelled) return
        // Yalnızca klana aktif katılmış oyuncular (joinedAt dolu)
        setPlayers(list.filter(isActivePlayer))
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e))
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const roster = useMemo<RosterMember[]>(() => {
    // Site üyesini ChestTracker oyuncusuna eşle (isim/takma ad ile)
    const userByPlayerName = new Map<string, UserProfile>()
    const matchedUids = new Set<string>()
    for (const u of users) {
      const p = findPlayer(players, [u.displayName])
      if (p) {
        userByPlayerName.set(p.name, u)
        matchedUids.add(u.uid)
      }
    }

    const sortByPoints = (a: RosterMember, b: RosterMember) =>
      (b.player?.points ?? 0) - (a.player?.points ?? 0)

    // 1) Site üyesi + ChestTracker'da eşleşen oyuncular
    const matched = players
      .filter((p) => userByPlayerName.has(p.name))
      .map((player) => ({ player, siteUser: userByPlayerName.get(player.name) ?? null }))
      .sort(sortByPoints)

    // 2) ChestTracker'da var, sitede kayıtlı değil
    const nonMembers = players
      .filter((p) => !userByPlayerName.has(p.name))
      .map((player) => ({ player, siteUser: null }))
      .sort(sortByPoints)

    // 3) Sitede kayıtlı ama ChestTracker'da yok → klandan ayrılanlar (en altta)
    const leftClan = users
      .filter((u) => !matchedUids.has(u.uid))
      .map((siteUser) => ({ player: null, siteUser }))
      .sort((a, b) => (a.siteUser?.displayName ?? '').localeCompare(b.siteUser?.displayName ?? ''))

    return [...matched, ...nonMembers, ...leftClan]
  }, [players, users])

  return { roster, players, users, clan, loading, error }
}
