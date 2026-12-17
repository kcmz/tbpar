# Firebase GitHub Actions Deploy - Setup Guide

## 1. GitHub Secrets'i Ayarlamak

### Firebase Token oluşturma:

```bash
# TBPAR klasöründeki terminalde (PowerShell veya Bash)
firebase login:ci
```

Terminalde bir token göreceksiniz. Bu token'ı kopyalayın.

### GitHub'a Token'ı Ekle:

1. GitHub repo'nuzu açın
2. **Settings** → **Secrets and variables** → **Actions** → **New repository secret**
3. **Name**: `FIREBASE_TOKEN`
4. **Value**: `firebase login:ci` ile elde ettiğiniz token değeri
5. **Secret** butonuna basarak kaydedin

## 2. Workflow Nasıl Çalışır?

### Trigger'lar:
- `main` branch'a push yapıldığında otomatik başlar
- `main` branch'ta pull request olduğunda çalışır

### Job Sequences:
1. **Checkout code** - Repoyu indirir
2. **Setup Node.js** - Node.js 20 sürümünü ayarlar
3. **Install dependencies** - `npm ci` ile temiz bağımlılıkları yükler
4. **Build frontend** - `npm run build` ile React uygulamasını build eder (`dist/` klasörü oluşturur)
5. **Deploy Hosting** - Firebase Hosting'e `dist/` içeriğini yükler
6. **Deploy Functions** - Cloud Functions'ları `functions/` ile derler ve deploy eder

## 3. Firebase Proje Bilgisi

Bu workflow için `projectId: tbpar` ayarlanmıştır. Eğer Firebase proje ID'niz farklıysa, `.github/workflows/firebase-deploy.yml` dosyasındaki ilgili satırı değiştirin.

## 4. Cloud Functions İçin Ek Ayarlar

Eğer Functions kodunda değişiklik yapıyorsanız:

- Workflow `--only functions` argüsü ile sadece functions deploy edilir
- Her iki deploy de aynı `FIREBASE_TOKEN` ile yapılır
- Functions `package.json` dosyasında `"type": "module"` veya `"type": "commonjs"` olabilir - workflow bunu otomatik algılar

## 5. Manual Deploy (Eğer Actions Çalışmazsa)

Terminalde doğrudan çalıştırabilirsiniz:

```bash
# 1. Kodu GitHub'a pushla
git push origin main

# 2. Veya localde:
cd D:\_Codes-Latest\TBPAR
npm run build
firebase deploy
# Veya sadece hosting için:
firebase deploy --only hosting
# Sadece functions için:
firebase deploy --only functions
```

## 6. Troubleshooting

### Build Hatası:
- `npm ci` yerine `npm install` deneyin (bazı package-lock.json uyumsuzlukları olabilir)
- `node_modules` silinip `npm install` yapın

### Deploy Hatası:
- `FIREBASE_TOKEN` secret'ın doğru tanımlı olduğundan emin olun
- Firebase project ID'si (`tbpar`) doğru olduğundan emin olun
- Kullanıcının o Firebase projesine erişim izni olduğundan emin olun

### Functions Hatası:
- `functions/index.js`'taki `require('firebase-functions/v2/...)` import'lar doğrultuluyor mu?
- `package.json` functions version'u yeterli yüksek mü? (>= 1.0.0)

## 7. Deployment Sonrası Kontrol

Deploy tamamlandıktan sonra:
- Firebase Console → Hosting: Yeni sürümünüz görünüyor mu?
- Firebase Console → Functions: Cloud Functions listeniz güncel mi?
- Uygulamayı test edin: `https://tbpar.web.app`