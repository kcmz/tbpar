# PAR — Power and Respect (Total Battle, Kingdom 92)

Klan içi haberleşme, duyuru ve hızlı erişim web sitesi. Firebase (Hosting + Auth + Firestore) üzerinde çalışır.

## Özellikler
- 5 dil: 🇹🇷 Türkçe, 🇬🇧 İngilizce, 🇪🇸 İspanyolca, 🇩🇪 Almanca, 🇵🇹 Portekizce
- E-posta + şifre ile kayıt; lider/kıdemli onayı sonrası erişim
- Roller: **lider**, **kidemli** (duyuru/link yönetimi, üye onayı), **uye** (okuma)
- Roller ve onaylar Firestore Security Rules ile sunucu tarafında zorlanır

## Kurulum
1. Firebase Console'da proje oluşturun → Authentication'da **Email/Password** sağlayıcısını açın → Firestore oluşturun.
2. `.env.example` dosyasını `.env` olarak kopyalayın ve proje ayarlarındaki config değerlerini girin.
3. `npm install`
4. `npm run dev` → http://localhost:5173

## Deploy
```bash
npm i -g firebase-tools
firebase login
firebase deploy --only firestore:rules,hosting
```

## İlk Lider Hesabı (bootstrap)
İlk kayıt olan kullanıcı `pending` olur. Firebase Console → Firestore → `users` koleksiyonundan kendi dokümanınızı bulun ve `status: "active"`, `role: "lider"` yapın. Sonrasındaki tüm onay/rol işlemleri siteden yapılabilir.

## Yerel Test
Firebase config (.env) olmadan site derlenir ama veri çekmez. Dev'de config girmeyi unutmayın.

## Başka bir klana kurma (White-label)

Bu kod tabanı tek klana özgü değildir. Yeni bir klan için **tek konfig dosyası + 2 görsel + env** düzenleyip aynı kodu kullanabilirsiniz.

### 1) Klan kimliği — `src/brand.ts`
Tüm ayarlar burada: klan adı (`name`, `full`, `kingdom`, `tagline`, `description`), **tema renkleri** (`theme` — `styles.css`'teki CSS değişkenlerini runtime'da override eder, CSS'e dokunmaya gerek yok), iletişim (`contact`) ve görsel yolları (`assets`).

### 2) Görseller — `public/brand/`
- `logo.jpg` — klan logosu (favicon, header, giriş ekranları, bildirim ikonu, manifest)
- `main.jpg` — arkaplan görseli

### 3) E-posta / site — `functions/brand.js`
`name`, `siteUrl`, `adminEmail`, `mailFrom`, `mailReplyTo` (src/brand.ts ile aynı değerleri taşımalı). Deploy: `firebase deploy --only functions`.

### 4) Çok dilli metinler — `src/i18n/*.json` (9 dil)
Her dilde şu anahtarları klanınıza göre güncelleyin:
- `clanName`, `clanFull`, `kingdom`
- `home.tagline`, `home.welcome`
- `links.disclaimer`, `mailPrefs.hint`, `mailPrefs.noReply`, `notifications.testTitle`

### 5) Firebase — `.env` ve `.firebaserc`
- `.env` → `.env.example`'dan kopyalayıp kendi Firebase config değerlerini girin
- `.firebaserc` → kendi proje id'nizi yazın (veya `firebase use --add`)

### 6) Build & Deploy
```bash
npm run build
npx firebase deploy --only hosting
```
`brand.ts` değişiklikleri build sırasında `index.html` (title, description, icon, theme-color), `manifest.json` ve service worker'a otomatik enjekte edilir.
