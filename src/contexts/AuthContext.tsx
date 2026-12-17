import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import {
  onAuthStateChanged,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth'
import { setDoc, doc, onSnapshot } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import { isAdminEmail, type UserProfile, type Role } from '../types'

interface AuthContextValue {
  fbUser: FirebaseUser | null
  profile: UserProfile | null
  loading: boolean
  isManager: boolean // duyuru/link yönetimi + üye onayı (admin, lider, kıdemli)
  isLider: boolean // rol atayabilir (admin, lider)
  isAdmin: boolean // sabit admin e-postası
  myRole: Role | null
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>({
  fbUser: null,
  profile: null,
  loading: true,
  isManager: false,
  isLider: false,
  isAdmin: false,
  myRole: null,
  logout: async () => {},
})

export function AuthProvider({ children }: { children: ReactNode }) {
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let unsubProfile: (() => void) | null = null

    const unsub = onAuthStateChanged(auth, (user) => {
      setFbUser(user)
      if (unsubProfile) {
        unsubProfile()
        unsubProfile = null
      }
      if (user) {
        // Kullanıcının profil/rol bilgisi users koleksiyonundan gerçek zamanlı izlenir

        unsubProfile = onSnapshot(
          doc(db, 'users', user.uid),
          async (snap) => {
            if (snap.exists()) {
              const p = { uid: snap.id, ...(snap.data() as Omit<UserProfile, 'uid'>) }
              setProfile(p)
              // DB'de kayıtlı dil varsa ve yerel tercihten farklıysa onu uygula
              if (p.language && p.language !== localStorage.getItem('par-lang')) {
                import('../i18n').then(({ setLanguage }) => setLanguage(p.language!))
              }
            } else {
              // Profil yoksa (ilk Google girişi) otomatik oluştur:
              // admin e-postası aktif+admin; diğerleri pending+uye (onay bekler)
              const admin = isAdminEmail(user.email)
              const p = {
                email: user.email ?? '',
                displayName: user.displayName ?? user.email?.split('@')[0] ?? 'Member',
                role: admin ? ('admin' as const) : ('uye' as const),
                status: admin ? ('active' as const) : ('pending' as const),
                createdAt: Date.now(),
                // Google ile gelen kullanıcı oyuncu adını kendisi belirlemeli
                needsName: !admin,
              }
              try {
                await setDoc(doc(db, 'users', user.uid), p)
                setProfile({ uid: user.uid, ...p })
              } catch {
                setProfile(null)
              }
            }
            setLoading(false)
          },
          () => setLoading(false),
        )
      } else {
        setProfile(null)
        setLoading(false)
      }
    })

    return () => {
      if (unsubProfile) unsubProfile()
      unsub()
    }
  }, [])

  // Admin e-postası profil dokümanından bağımsız olarak her zaman 'admin' sayılır
  const myRole: Role | null = profile
    ? isAdminEmail(profile.email)
      ? 'admin'
      : profile.role
    : null

  const isAdmin = profile?.status === 'active' && myRole === 'admin'
  const isLider = profile?.status === 'active' && (isAdmin || myRole === 'lider')
  const isManager =
    profile?.status === 'active' && (isAdmin || myRole === 'lider' || myRole === 'kidemli')

  async function logout() {
    await signOut(auth)
  }

  return (
    <AuthContext.Provider
      value={{ fbUser, profile, loading, isManager, isLider, isAdmin, myRole, logout }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}

