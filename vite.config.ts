import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { BRAND } from './src/brand'

// Brand yer tutucuları → gerçek değerler (index.html, manifest.json, service worker)
const BRAND_MAP: Record<string, string> = {
  '%BRAND_NAME%': BRAND.name,
  '%BRAND_FULL%': BRAND.full,
  '%BRAND_TAGLINE%': BRAND.tagline,
  '%BRAND_DESCRIPTION%': BRAND.description,
  '%BRAND_THEME_COLOR%': BRAND.theme.themeColor,
  '%BRAND_LOGO%': BRAND.assets.logo,
  '%BRAND_SITE_URL%': BRAND.contact.siteUrl,
}

function fillBrand(src: string): string {
  let out = src
  for (const [k, v] of Object.entries(BRAND_MAP)) out = out.replaceAll(k, v)
  return out
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')

  return {
    plugins: [
      react(),
      {
        name: 'firebase-sw-config-inject',
        // index.html içindeki %BRAND_*% yer tutucularını brand.ts'ten doldur
        transformIndexHtml(html) {
          return fillBrand(html)
        },
        buildStart() {
          const swPath = resolve(__dirname, 'public/firebase-messaging-sw.js')
          try {
            let src = readFileSync(swPath, 'utf8')
            let changed = false
            for (const [key, value] of Object.entries(env)) {
              const placeholder = `__${key}__`
              if (src.includes(placeholder)) {
                src = src.replaceAll(placeholder, value)
                changed = true
              }
            }
            if (changed) {
              writeFileSync(swPath, src, 'utf8')
              console.log('✓ public/firebase-messaging-sw.js config güncellendi')
            }
          } catch (e) {
            console.error('public/firebase-messaging-sw.js güncellenemedi:', e)
          }
        },
        closeBundle() {
          const p = resolve(__dirname, 'dist/firebase-messaging-sw.js')
          try {
            let src = readFileSync(p, 'utf8')
            for (const [key, value] of Object.entries(env)) {
              src = src.replaceAll(`__${key}__`, value)
            }
            src = fillBrand(src)
            writeFileSync(p, src)
            console.log('✓ firebase-messaging-sw.js config + brand enjekte edildi')
          } catch (e) {
            console.error('firebase-messaging-sw.js config enjeksiyonu başarısız:', e)
          }

          // manifest.json: brand yer tutucularını doldur
          const m = resolve(__dirname, 'dist/manifest.json')
          try {
            let mf = readFileSync(m, 'utf8')
            mf = fillBrand(mf)
            writeFileSync(m, mf)
            console.log('✓ manifest.json brand enjekte edildi')
          } catch (e) {
            console.error('manifest.json brand enjeksiyonu başarısız:', e)
          }
        },
      },
    ],
  }
})
