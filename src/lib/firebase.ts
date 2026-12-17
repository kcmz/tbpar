import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getFunctions } from 'firebase/functions'
import { getStorage } from 'firebase/storage'
import { getMessaging, isSupported } from 'firebase/messaging'

// Firebase proje yapılandırması — .env dosyasından okunur.
// VITE_ önekli değişkenler Vite tarafından istemciye sunulur (Firebase config bunun için tasarlanmıştır,
// güvenlik Firestore Security Rules ile sağlanır).
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FB_API_KEY,
  authDomain: import.meta.env.VITE_FB_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FB_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FB_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FB_MSG_SENDER_ID,
  appId: import.meta.env.VITE_FB_APP_ID,
}

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
// Cloud Functions (ör. syncEvents — etkinlik takvimi)
export const functions = getFunctions(app)
// Storage (marka görselleri: logo, arkaplan)
export const storage = getStorage(app)

// FCM yalnızca destekleyen tarayıcılarda (HTTPS + service worker) kullanılabilir
export const messaging = isSupported().then((s) => (s ? getMessaging(app) : null))

