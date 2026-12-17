import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './i18n'
import './styles.css'
import { AuthProvider } from './contexts/AuthContext'
import { BrandProvider } from './contexts/BrandContext'
import { watchForegroundMessages } from './lib/notifications'
import { applyBrandTheme } from './lib/applyBrandTheme'

// Tema renklerini ilk boyamadan önce uygula (brand.ts'ten okur)
applyBrandTheme()

// Sekme içi bildirim dinleyicisi (site açıkken push gelirse)
watchForegroundMessages()

// Service worker'ı erken kaydet — bildirim izni verilinceye kadar AKTİF olsun
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/firebase-messaging-sw.js').catch(() => {})
  })
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <BrandProvider>
          <App />
        </BrandProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)

