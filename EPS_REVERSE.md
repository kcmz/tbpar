# k122.net/eps — Hesap Modelinin Tersi Mühendisliği

Bu dosya, `k122.net/eps` (Epic Stack Calculator / calc2) sayfasının hesap mantığının
yerelde (`src/lib/epsLocalCalc.ts`) yeniden üretilebilmesi için yapılan çıkarımın
özetidir. Amaç: sonuç üretimi için dış siteye (ve dolayısıyla vekil sunucuya) bağımlılığı
kaldırmak; vekil yalnızca kalibrasyon verisi üretmek için kullanılır.

Örnek veriler: `eps_data/*.json` (toplam 67 yapılandırma×Leadership örneği).
Örnekleri toplayanlar: `eps_probe.mjs`, `eps_probe2.mjs`, `eps_probe3.mjs`.

---

## 1. Sitede görünen "can" değeri ne?

Sitede bir satırda gösterilen **can**, o birimin yığınına ayrılan **toplam puandır**,
birim başına can değildir. Örnek (`L = 90170`, G seviye penceresi 9):

```
Unit: 9 Flying    health: 46025    count: 10
Unit: 9 Flying    health: 46025    count: 2
```

Aynı grubun iki alt tipinde `health` aynı kalır; yalnızca `count` değişir.

## 2. Çekirdek model

Her grup için bir **bütçe** `B` vardır ve grup içindeki birimler HP'lerine göre doldurulur:

```
count_i = floor(B / hp_i)          (artık bütçe bir sonraki birime devredilir)
```

Bu tek satır, toplanan **67/67** örnekten çıkan **1380 yığının tamamını birebir**
üretir (`node eps_local_validate.mjs` → 1380/1380).

## 3. Grup tanımı

| Blok | Gruplama | Gözlem |
|---|---|---|
| Paralı askerler (Mercenaries) | tek grup | tüm birimler payı kullananların toplamı = `B ± 0.99` |
| Monsters (M) | seviye penceresi boyunca tek grup | aynı |
| Specialists (S) | seviye penceresi boyunca tek grup | aynı |
| Guardsmen (G) | **seviye + tip (tier) başına ayrı grup** | örnek: 9 Flying ≠ 9 Mounted ≠ 9 Infantry |

Önemli: 67 örnek içinde **hiçbir G birimi kendi grubunun bütçesini tamamen tüketmemiş**,
hepsinde sıfıra yakın artık kalmıştır. Yani "bütçe bir sonraki seviyeye/tipe devredilmiyor"
varsayımı veriyle çelişmez; G için seviye/tip başına ayrı bütçe en sağlam yorumdur.

## 4. Bütçenin Leadership'a bağımlılığı

Grup bütçeleri `L`'ye bağlı, monoton artan, **merdiven (basamaklı)** fonksiyonlardır.
G9 örneği (`B` = türetilen bütçe):

| L aralığı | B (G9) |
|---|---|
| ≤ 12210 | ~0 |
| 12210–24010 | 6276 |
| 24010–29810 | 12804 |
| 29810–34090 | 18554 |
| 34090–45130 | 25804 |
| 45130–… | 32700 |

Kapanışa doğru basamaklar sıklaşır (`ΔB/L`: 0.261 → 0.356 → 0.403 → 0.457 → 0.519 …).
Formül kapalı hâlde **çıkarılamadı**; bu yüzden motor, bütçeyi oracle yanıtından türetip
önbelleğe alır (`deriveEpsCalib`) ve aynı yapılandırma + aynı `L` için ağa gitmeden üretir.

Gözlem (ÖLÇÜLDÜ — `node eps_invariance.mjs`): bütçeler **yalnızca `L`'ye değil, yapılandırmaya da
bağlıdır.** Aynı `L` için 414 yapılandırma çifti karşılaştırıldı, 375'inde en az bir birimin bütçesi
farklı çıktı. Örnekler (`L = 90000`):

- Tier etkisi büyük: `9-1-9-1-9-1` → WYVERN bütçesi 184.230.000, `9-4-9-4-9-4` → 14.490.000.
- Sadece monster tier'i değişse (`9-4-9-4-9-4` → `9-4-9-4-9-3`) paralı asker ve uzman bütçeleri
  de kayıyor (QUICKSAND 15.510.000 → 15.576.000).

Bu yüzden kalibrasyon **yapılandırma anahtarı (`epsConfigKey`) + `L`** ile saklanır; yapılandırmalar
arası önbellek paylaşımı güvenlik açısından değil, **yanlış sonuç vermeyeceği için** yapılmaz.
Sonuç: her yeni `(yapılandırma, L)` çifti için bir kez oracle'a gidilir, sonrası yereldir.

## 5. Sıralama (çıktı düzeni)

Blok sırası sabittir: **Mercenaries → Monsters (seviye azalan) → Guardsmen (seviye azalan)
→ Specialists (seviye azalan)**. Seviye içindeki birim sırası yapılandırmaya göre sabittir
(gözlenen tüm örneklerde aynı). Bu sıralama `src/lib/epsUnits.ts` içindeki topolojik
sıraya (`EPS_UNIT_ORDER`) gömülüdür.

## 6. Katalog ve yeniden üretim

- `eps_gen_units.mjs`: `eps_data/` altındaki tüm örneklerden
  - birim HP değerlerini (hepsi **tam sayı**; 97 birim, 0 hata),
  - G/S/M seviye+tip kombinasyonlarının görüntülenme koşullarını (min seviye / min tier),
  - blok sırası + gözlenen ilk geçiş sırasını
  çıkarır ve `src/lib/epsUnits.ts` dosyasını üretir.
  - Çakışan görüntülenme koşulu bulunursa (g-gt 1..12 × s-st × m-mt exhaustive aranır)
    `çakisan: 0` olmalıdır; sıralama döngüsü tespit edilirse script hata verir.
- `eps_local_validate.mjs`: `eps_data/` dosyalarını iki geçişte doğrular
  (1. `deriveEpsCalib` ile bütçeleri türet, 2. `calcEpsLocal` ile yeniden üret).
  Beklenen çıktı: `birebir dosya: 67 | farkli: 0 | guvenilmez: 0` ve
  birebir üretilen yığın sayısı (1380). **Katalogda olmayan birim çıkarsa script hata verir**
  → yapılması gereken: yeni örnek toplayıp `npm run eps:gen`.
  Motor bundle'ını (`tmp_epsEngine.mjs`) gerekirse kendisi derler, sonunda siler;
  sapma varsa **çıktı kodu 1** döner (CI / pre-commit için uygun).
- `eps_flow_test.mjs` (`npm run eps:flow`): hook'un önbellek akışını simüle eder —
  soğuk önbellekte oracle'a düşülür, örnek biriktirilir, aynı `(yapılandırma, L)` için
  yerel üretim sitedeki sonuçla birebir eşleşmeli, `L+1` için tekrar ağa düşülmeli.
  Beklenen: `yerel isabet + birebir sonuc: 10 | ... ag fallback: 67`.
- `eps_invariance.mjs`: aynı `L` için farklı yapılandırmaların bütçelerini karşılaştırır
  (bütçelerin yapılandırma-bağımlı olduğunu — yani config anahtarının zorunlu olduğunu — gösteren regresyon kontrolü).
- `eps_fit.mjs`: grup bütçelerinin `L`'ye göre basamaklarını raporlar (analiz aracı).
- `eps_gen_calib.mjs` (`npm run eps:calib`): `eps_data` örneklerinden **yerleşik kalibrasyon
  paketini** üretir → `src/lib/epsDefaultCalib.ts` (67 örnek / 28 yapılandırma). Her örneği
  kendisi doğrular; paketten üretilen sonuç oracle ile birebir değilse çıkış kodu 1 döner.
  `eps:check` zincirine bağlıdır. **Gömülüdür, Firestore'a yazılmaz.**

## 7. Uygulama akışı — Calc sayfasındaki üç ayrı sekme

Calc sayfası üç ayrılabilir sekmeye bölündü; iki Epic Stack sekmesi girdileri ve kalibrasyonu
paylaşır (`useEpsCalc` modül düzeyinde tek bir store tutar, `useSyncExternalStore` ile okunur):

| Sekme | Etiket | Ağ davranışı |
|---|---|---|
| `main` | 🧮 Epic Army Stacking | bu belgenin konusu değil |
| `eps` | ⚔️ Epic Stack (k122.net) | **her zaman** `calcEps` vekiline gider; erişim hatasında `eps.error` gösterir, yerel motora düşmez |
| `epsLocal` | ⚡ Yerel Epic Stack | **asla** gitmez; yalnızca birikmiş kalibrasyonla cihazda üretir |

**⚔️ k122.net sekmesi** (`<EpsPanel mode="remote">`):

1. `calcEps` Cloud Function çağrılır → sonuç 🌐 rozetiyle gösterilir (`eps.remoteHint`).
2. Başarılı yanıt `deriveEpsCalib(items, L)` ile grup bütçelerine dönüştürülür, `epsCalib`
   örneğine eklenir (yapılandırma başına en fazla 6 örnek, en fazla 30 yapılandırma — LRU)
   ve `calc/{uid}.epsCalib` alanına yazılır. Panel, değerin artık ⚡ sekmesinde de
   hesaplanabildiğini `eps.calibSaved` notuyla söyler.

**⚡ Yerel sekme** (`<EpsPanel mode="local">`):

1. Örnekler **yerleşik paketten** gelir: `src/lib/epsDefaultCalib.ts` (`eps_data`'dan `npm run
   eps:calib` ile üretilir; 67 örnek / 28 yapılandırma) + kullanıcının kendi `epsCalib` örnekleri
   (aynı `L`'de kullanıcınınki önceliklidir). Kullanıcının önceden k122.net'den hesap yapmasına
   **gerek yoktur** — sekme açılışta çalışır (`eps_flow_test.mjs` → `yerlesik paket ilk denemede
   birebir: 67/67`).
2. Girdiğiniz `L` bilinen bir örneğe tam eşitse ⚡ butonu görünür ve `calcEpsLocal` sonucu anında
   üretir (⚡ rozeti, `eps.localHint`). Eşit değilse buton **gizlenir** — "önce kalibrasyon yap"
   uyarısı ve sekme yönlendirmesi **yoktur**; yalnızca hazır `L` çipleri listelenir
   (`eps.readyL` / `eps.pickReady`), çipe dokunmak `L`'yi yazar ve hesabı anında yapar.
3. Yapılandırmanın hiç örneği yoksa buton/uyarı hiç görünmez; yalnızca nötr `eps.noLocalData`
   notu kalır. Bu sekme **asla** ağa gitmez, sonuç uydurmaz.


Kalibrasyon, kullanıcının kendi `calc/{uid}` belgesinin `epsCalib` alanında saklanır
(mevcut Firestore kuralları bu belgeyi zaten yalnızca sahibine açar → kural değişikliği gerekmez).

## 8. Bilinen sınırlar

- Yerel motor, **yerleşik paketteki 28 yapımda ve daha önce oracle'dan görülmüş**
  `(yapılandırma, L)` çiftleri için kesindir. Kapsamayan bir `L` değeri ilk seferde ağa gider
  (kalibrasyon önbelleği zamanla dolar).
- Site tarafında birim/HP verisi değişirse doğrulayıcı "katalogda olmayan birim" ile patlar;
  `eps_data` örnekleri yenilenip `npm run eps:gen` çalıştırılır.
- `L` formülü kapalı hâlde çıkarılamadığı için kalibrasyonsuz (soğuk) tahmin yapılmaz;
  `EpsCalib.samples[].budgets` olmadan hiçbir sonuç uydurulmaz.
- Kullanıcı örnekleri kullanıcı başına `calc/{uid}.epsCalib` altında tutulur; yerleşik paket ise
  uygulamaya gömülüdür (`src/lib/epsDefaultCalib.ts`) ve **Firebase'e yazılmaz**. Kullanıcılar
  arası paylaşılan bir koleksiyon **bilerek** kullanılmadı (güvenlik kurallarında yazma yetkisi
  genişletmek gerekirdi).
