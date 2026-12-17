/* Firebase Cloud Messaging — arka plan bildirim service worker'ı.
   Build sırasında config import.meta.env'den enjekte edilir (public/__sw.js şablonundan). */
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js')

const firebaseConfig = {
  apiKey: 'AIzaSyAdXkEcwBfR3wLLJi7XrD3G0u4TbFTP57M',
  authDomain: 'tbpar-k92.firebaseapp.com',
  projectId: 'tbpar-k92',
  storageBucket: 'tbpar-k92.firebasestorage.app',
  messagingSenderId: '421303496322',
  appId: '1:421303496322:web:2dfa2dcb378044279e0e9b',
}

firebase.initializeApp(firebaseConfig)

try {
  const messaging = firebase.messaging()
  messaging.onBackgroundMessage((payload) => {
    const title = (payload.data && payload.data.title) || '%BRAND_NAME%'
    const body = (payload.data && payload.data.body) || ''
    self.registration.showNotification(title, {
      body,
      icon: '%BRAND_LOGO%',
      badge: '%BRAND_LOGO%',
      tag: '%BRAND_NAME%-announcement',
      data: { url: '%BRAND_SITE_URL%/announcements' },
    })
  })

  // Bildirime dokununca duyurular sayfasını aç
  self.addEventListener('notificationclick', (event) => {
    event.notification.close()
    const url = (event.notification.data && event.notification.data.url) || '%BRAND_SITE_URL%/announcements'
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          if (client.url.startsWith('%BRAND_SITE_URL%') && 'focus' in client) return client.focus()
        }
        return self.clients.openWindow(url)
      }),
    )
  })
} catch (e) {
  // FCM başlatılamazsa SW sessizce çalışmaya devam eder
}
