# ===========================================================================
#  KLAN SITESI — SIFIRDAN KURULUM SIHIRBAZI
#  Kullanim: KURULUM.bat dosyasina CIFT TIKLAYIN.
#  Bu dosya sihirbazin asil mantigini yurutur; elle calistirmak gerekmez.
# ===========================================================================
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
try { $OutputEncoding = [System.Text.Encoding]::UTF8 } catch {}
$ErrorActionPreference = 'Continue'

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location -LiteralPath $ScriptDir

# ---- Renkli cikti yardimcilari ----
function Title($t){
  Write-Host ''
  Write-Host ('=' * 64) -ForegroundColor Cyan
  Write-Host "  $t" -ForegroundColor Cyan
  Write-Host ('=' * 64) -ForegroundColor Cyan
}
function Step($n, $t){ Write-Host ''; Write-Host "[$n] $t" -ForegroundColor Yellow }
function Ok($m){ Write-Host "  [OK] $m" -ForegroundColor Green }
function Info($m){ Write-Host "  ... $m" -ForegroundColor Gray }
function Warn($m){ Write-Host "  [!] $m" -ForegroundColor DarkYellow }
function Err($m){ Write-Host "  [HATA] $m" -ForegroundColor Red }

function PauseEnd($code){
  Write-Host ''
  Read-Host 'Kapatmak icin Enter' | Out-Null
  exit $code
}

# Evet/Hayir sorusu (varsayilan Evet)
function AskYes($prompt){
  $a = Read-Host "$prompt [E/h]"
  return ($a -ne 'h' -and $a -ne 'H')
}
# Bos olmayan deger iste (varsayilan verilebilir)
function Ask($prompt, $default){
  $shown = if ($default) { " [$default]" } else { '' }
  $v = Read-Host "$prompt$shown"
  if ([string]::IsNullOrWhiteSpace($v)) { return $default }
  return $v.Trim()
}

Title 'KLAN SITESI — SIFIRDAN KURULUM SIHIRBAZI'
Info 'Bu sihirbaz su adimlari sirayla yapar:'
Info '  1) Node.js + bagimliliklar (npm install)'
Info '  2) Firebase CLI + oturum'
Info '  3) Proje secimi + .env / .firebaserc olusturma'
Info '  4) Klan kimligi (brand.ts: isim, renk, siteUrl)'
Info '  5) E-posta gonderim hesabi (functions/.env)'
Info '  6) Gmail uygulama sifresi -> Secret Manager (EKRANDA GOZUKMEZ)'
Info '  7) Build + Deploy (kurallar, functions, hosting)'
Info ''
Info 'Sifreyi SEN yazarsin; ekranda GOZUKMEZ.'
Write-Host ''

# ===========================================================================
#  ADIM 1 — Node.js
# ===========================================================================
Step 1 'Node.js kontrolu'
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  Err 'Node.js bulunamadi. Lutfen kurun: https://nodejs.org (LTS onerilir)'
  Warn 'Kurduktan sonra bu dosyayi yeniden calistirin.'
  PauseEnd 1
}
$nodeVer = (& node --version 2>&1)
Ok "Node.js $nodeVer hazir."

# ===========================================================================
#  ADIM 2 — Bagimliliklar (npm install)
# ===========================================================================
Step 2 'Proje bagimliliklari (npm install)'
if (-not (Test-Path (Join-Path $ScriptDir 'node_modules'))) {
  Info 'node_modules yok; kok proje bagimliliklari kuruluyor...'
  & npm install --no-fund --no-audit
  if ($LASTEXITCODE -ne 0) { Err 'npm install (kok) basarisiz.'; PauseEnd 1 }
} else {
  Ok 'Kok bagimliliklar zaten kurulu.'
}

$fnDir = Join-Path $ScriptDir 'functions'
if (Test-Path (Join-Path $fnDir 'package.json')) {
  if (-not (Test-Path (Join-Path $fnDir 'node_modules'))) {
    Info 'Functions bagimliliklari kuruluyor...'
    Push-Location $fnDir
    & npm install --no-fund --no-audit
    Pop-Location
    if ($LASTEXITCODE -ne 0) { Err 'npm install (functions) basarisiz.'; PauseEnd 1 }
  } else {
    Ok 'Functions bagimliliklari zaten kurulu.'
  }
}

# ===========================================================================
#  ADIM 3 — Firebase CLI + oturum
# ===========================================================================
Step 3 'Firebase CLI ve oturum'
$fbIsNpx = $false
$fb = $null
$localFb = Join-Path $ScriptDir 'node_modules\.bin\firebase.cmd'
if (Test-Path $localFb) {
  $fb = $localFb
} elseif (Get-Command firebase -ErrorAction SilentlyContinue) {
  $fb = (Get-Command firebase).Source
} else {
  # Global kurulum yok -> npx ile (kok bagimliliklarda firebase-tools yoksa npx indirir)
  $fbIsNpx = $true
  Info 'Firebase CLI yerel degil; npx firebase kullanilacak.'
}

# Tek sarmalayici: hem "firebase ..." hem "npx firebase ..." durumlarini birlestirir
function Fb {
  param([Parameter(ValueFromRemainingArguments = $true)][string[]]$a)
  if ($fbIsNpx) { & npx firebase @a } else { & $fb @a }
}
if ($fbIsNpx) { Info 'Firebase: npx firebase' } else { Info "Firebase: $fb" }

Info 'Oturum kontrol ediliyor...'
$loginOut = (Fb login:list 2>&1 | Out-String)
if ($loginOut -notmatch '@') {
  Info 'Oturum acik degil; tarayici aciliyor (Google hesabinizla giris yapin)...'
  Fb login
  if ($LASTEXITCODE -ne 0) { Err 'Firebase girisi basarisiz.'; PauseEnd 1 }
}
Ok 'Firebase oturumu hazir.'

# ===========================================================================
#  ADIM 4 — Proje + .env + .firebaserc
# ===========================================================================
Step 4 'Firebase proje ve yapilandirma'

# Mevcut .firebaserc varsa default proje id'yi cek
$defProj = ''
$firebaserc = Join-Path $ScriptDir '.firebaserc'
if (Test-Path $firebaserc) {
  $raw = Get-Content -Raw -LiteralPath $firebaserc
  if ($raw -match '"default"\s*:\s*"([^"]+)"') { $defProj = $matches[1] }
}
if (-not $defProj) { $defProj = 'yeni-klan-proje' }

Info 'Bu klasoru AYNI projeye kuruyorsaniz mevcut ID ile devam edin.'
Info 'YENI bir klan/proje kuruyorsaniz oncelikle Firebase Console''da projeyi olusturun:'
Info '  https://console.firebase.google.com  -> "Proje ekle"'
Info '  (Olusturduktan sonra proje ID''sini buraya yazin.)'
Write-Host ''
$project = Ask 'Firebase proje ID' $defProj

# --- .env olustur (kok) ---
$envFile = Join-Path $ScriptDir '.env'
Write-Host ''
Info 'Firebase Web app yapilandirmasi gerekiyor (Firebase Console >'
Info 'Proje ayarlari > Genel > "SDK kurulumu ve yapilandirma" > Config).'
Info 'Mevcut .env varsa degerler onizleme olarak gosterilir; bos birakirsaniz korunur.'
Write-Host ''

function ReadEnvMap($path){
  $m = @{}
  if (Test-Path $path) {
    Get-Content -LiteralPath $path | ForEach-Object {
      if ($_ -match '^\s*([A-Za-z0-9_]+)=(.*)$') { $m[$matches[1]] = $matches[2].Trim() }
    }
  }
  return $m
}
$curEnv = ReadEnvMap $envFile

$askEnv = @{
  'VITE_FB_API_KEY'        = 'Firebase API Key (AIza...)'
  'VITE_FB_AUTH_DOMAIN'    = 'Auth Domain (proje.firebaseapp.com)'
  'VITE_FB_PROJECT_ID'     = 'Project ID'
  'VITE_FB_STORAGE_BUCKET' = 'Storage Bucket (proje.appspot.com veya .firebasestorage.app)'
  'VITE_FB_MSG_SENDER_ID'  = 'Messaging Sender ID (sayi)'
  'VITE_FB_APP_ID'         = 'App ID (1:...:web:...)'
  'VITE_FB_VAPID_KEY'      = 'Web Push VAPID Key (Cloud Messaging > Web Push certificates)'
}
$newEnv = @{}
foreach ($k in $askEnv.Keys) {
  $existing = if ($curEnv.ContainsKey($k)) { $curEnv[$k] } else { '' }
  $v = Ask $askEnv[$k] $existing
  $newEnv[$k] = $v
}
# Proje ID bos birakildiysa sorulan project ile doldur
if ([string]::IsNullOrWhiteSpace($newEnv['VITE_FB_PROJECT_ID'])) { $newEnv['VITE_FB_PROJECT_ID'] = $project }

# Yedek + yaz (sabit sira)
if (Test-Path $envFile) { Copy-Item -LiteralPath $envFile "$envFile.yedek" -Force; Info 'Yedek: .env.yedek' }
$envOrder = @('VITE_FB_API_KEY','VITE_FB_AUTH_DOMAIN','VITE_FB_PROJECT_ID','VITE_FB_STORAGE_BUCKET','VITE_FB_MSG_SENDER_ID','VITE_FB_APP_ID','VITE_FB_VAPID_KEY')
$envLines = @()
$envLines += '# Firebase proje yapilandirmasi (Firebase Console > Proje ayarlari > Genel > Config)'
foreach ($k in $envOrder) { $envLines += "$k=$($newEnv[$k])" }
$enc = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllLines($envFile, $envLines, $enc)
Ok '.env olusturuldu.'

# --- .firebaserc olustur (varsayilan proje) ---
$fbObj = "{`n  `"projects`": {`n    `"default`": `"$project`"`n  }`n}`n"
[System.IO.File]::WriteAllText($firebaserc, $fbObj, $enc)
Ok ".firebaserc olusturuldu (default: $project)."
Info 'Not: Hosting "target" (par-site -> tbpar) kullanildigi icin ilk deploy''da'
Info '      "target" tanimi gerekebilir. Asagida bu adim otomatik yapilacak.'


# ===========================================================================
#  ADIM 5 — Klan kimligi (src/brand.ts)
# ===========================================================================
Step 5 'Klan kimligi (brand.ts)'
$brandFile = Join-Path $ScriptDir 'src\brand.ts'

# Mevcut brand.ts degerlerini oku (varsayilan onizleme icin)
function BrandDefault($pattern, $fallback){
  if (Test-Path $brandFile) {
    $txt = Get-Content -Raw -LiteralPath $brandFile
    if ($txt -match $pattern) { return $matches[1] }
  }
  return $fallback
}
$b_name    = BrandDefault "name:\s*'([^']*)'" 'PAR'
$b_full    = BrandDefault "full:\s*'([^']*)'" 'Power and Respect'
$b_kingdom = BrandDefault "kingdom:\s*'([^']*)'" 'Kingdom 92'
$b_gold    = BrandDefault "gold:\s*'(#[0-9a-fA-F]{6})'" '#d4af37'
$b_site    = BrandDefault "siteUrl:\s*'([^']*)'" 'https://klan.web.app'

Write-Host ''
Info 'Klan kimligini girin (bos birakirsaniz mevcut deger korunur):'
$newName    = Ask 'Kisa ad (logo yani, e-posta oneki — orn. PAR)' $b_name
$newFull    = Ask 'Tam ad (orn. Power and Respect)' $b_full
$newKingdom = Ask 'Krallik (orn. Kingdom 92)' $b_kingdom
$newGold    = Ask 'Ana renk (hex, orn. #d4af37)' $b_gold
$newSite    = Ask 'Site URL (deploy sonrasi https://proje.web.app olacak)' $b_site

if (Test-Path $brandFile) {
  $bt = Get-Content -Raw -LiteralPath $brandFile
  # Sadece bilinen alanlari degistir (regex ile, ilk eslesme)
  $bt = $bt -replace "(name:\s*')[^']*(')", ("`${1}$newName`${2}")
  $bt = $bt -replace "(full:\s*')[^']*(')", ("`${1}$newFull`${2}")
  $bt = $bt -replace "(kingdom:\s*')[^']*(')", ("`${1}$newKingdom`${2}")
  $bt = $bt -replace "(gold:\s*')#[0-9a-fA-F]{6}(')", ("`${1}$newGold`${2}")
  $bt = $bt -replace "(themeColor:\s*')#[0-9a-fA-F]{6}(')", ("`${1}$newGold`${2}")
  $bt = $bt -replace "(siteUrl:\s*')[^']*(')", ("`${1}$newSite`${2}")
  Copy-Item -LiteralPath $brandFile "$brandFile.yedek" -Force; Info 'Yedek: src/brand.ts.yedek'
  [System.IO.File]::WriteAllText($brandFile, $bt, $enc)
  Ok "brand.ts guncellendi: $newName / $newFull / $newKingdom / ana renk $newGold"
} else {
  Warn 'src/brand.ts bulunamadi; bu adim atlandi.'
}

# ===========================================================================
#  ADIM 6 — E-posta gonderim hesabi (functions/.env)
# ===========================================================================
Step 6 'E-posta gonderim hesabi (functions/.env)'
$fenvFile = Join-Path $ScriptDir 'functions\.env'
$curFenv = ReadEnvMap $fenvFile
$defSmtpUser = if ($curFenv.ContainsKey('SMTP_USER')) { $curFenv['SMTP_USER'] } else { '' }

Write-Host ''
Info 'Gmail ile gonderim yapilir. Gonderici Gmail''de 2-Adimli Dogrulama ACIK olmali.'
$smtpUser = Ask 'Gonderen Gmail adresi (SMTP_USER)' $defSmtpUser
if ([string]::IsNullOrWhiteSpace($smtpUser) -or $smtpUser -notmatch '@') { Err 'Gecerli bir e-posta girin.'; PauseEnd 1 }
$mailDisplay = Ask 'Gosterilecek gonderici adi' $newName
$replyTo = Ask 'Yanit adresi / Reply-To' $smtpUser
$mailFrom = "$mailDisplay <$smtpUser>"

if (Test-Path $fenvFile) { Copy-Item -LiteralPath $fenvFile "$fenvFile.yedek" -Force; Info 'Yedek: functions/.env.yedek' }
$h = if ($curFenv.ContainsKey('SMTP_HOST')) { $curFenv['SMTP_HOST'] } else { 'smtp.gmail.com' }
$p = if ($curFenv.ContainsKey('SMTP_PORT')) { $curFenv['SMTP_PORT'] } else { '465' }
$s = if ($curFenv.ContainsKey('SMTP_SECURE')) { $curFenv['SMTP_SECURE'] } else { 'true' }
$fLines = @(
  "MAIL_FROM=$mailFrom",
  "MAIL_REPLY_TO=$replyTo",
  "SMTP_HOST=$h",
  "SMTP_PORT=$p",
  "SMTP_SECURE=$s",
  "SMTP_USER=$smtpUser"
)
[System.IO.File]::WriteAllLines($fenvFile, $fLines, $enc)
Ok "MAIL_FROM = $mailFrom"
Ok "SMTP_USER = $smtpUser"

# ===========================================================================
#  ADIM 7 — Gmail uygulama sifresi -> Secret Manager
# ===========================================================================
Step 7 'Gmail uygulama sifresi (Firebase Secret Manager)'
Info '16 haneli uygulama sifresi uretin:  https://myaccount.google.com/apppasswords'
Info 'Siradaki adimda sifreyi SEN yazacaksin (ekranda GOZUKMEZ).'
Read-Host 'Hazirsaniz Enter basin' | Out-Null
Fb functions:secrets:set SMTP_PASSWORD --project $project
if ($LASTEXITCODE -ne 0) { Err 'Secret kaydedilemedi (yine de devam edilebilir).' } else { Ok 'SMTP_PASSWORD guncellendi.' }


# ===========================================================================
#  ADIM 8 — Build
# ===========================================================================
Step 8 'Uretim derlemesi (build)'
Info 'tsc -b + vite build calistiriliyor (1-2 dk surebilir)...'
& npm run build
if ($LASTEXITCODE -ne 0) { Err 'Build basarisiz. Hatalari yukarida inceleyin.'; PauseEnd 1 }
Ok 'Build tamamlandi (dist/ hazir).'

# ===========================================================================
#  ADIM 9 — Deploy
# ===========================================================================
Step 9 'Deploy (kurallar + functions + hosting)'
Info 'Her adim [E/h] ile onaylanir. "h" yazarsaniz o adim atlanir.'
Write-Host ''

# --- 9a) Guvenlik kurallari (firestore + storage) ---
if (AskYes 'Guvenlik kurallari (firestore + storage) deploy edilsin mi?') {
  Fb deploy --only firestore:rules,storage --project $project
  if ($LASTEXITCODE -eq 0) { Ok 'Kurallar deploy edildi.' } else { Err 'Kural deploy basarisiz.' }
} else { Info 'Kurallar atlandi.' }

# --- 9b) Cloud Functions ---
if (AskYes 'Cloud Functions deploy edilsin mi?') {
  Fb deploy --only functions --project $project
  if ($LASTEXITCODE -eq 0) { Ok 'Functions deploy edildi.' } else { Err 'Functions deploy basarisiz.' }
} else { Info 'Functions atlandi.' }

# --- 9c) Hosting (site) ---
if (AskYes 'Site (hosting) deploy edilsin mi?') {
  # firebase.json "par-site" target kullanir. Yeni projede bu target yoksa
  # once hosting:site ile site olusturulup target baglanir.
  $siteId = if ($newSite -match 'https?://([a-z0-9-]+)\.web\.app') { $matches[1] } else { '' }
  $targetName = 'par-site'
  Info "Hosting target: $targetName  (site: $siteId)"
  # Target'in var olup olmadigini kontrol et; yoksa olustur
  $tList = (Fb target:list --project $project --type hosting 2>&1 | Out-String)
  if ($tList -notmatch [regex]::Escape($targetName)) {
    Warn "Target '$targetName' bu projede tanimli degil; olusturuluyor..."
    Fb hosting:sites:create $siteId --project $project 2>&1 | Out-Null
    Fb target:apply hosting $targetName $siteId --project $project
    if ($LASTEXITCODE -eq 0) { Ok "Target olusturuldu: $targetName -> $siteId" } else { Warn 'Target olusturulamadi (site zaten varsa sorun degil).' }
  } else {
    Ok "Target '$targetName' zaten tanimli."
  }
  Fb deploy --only hosting --project $project
  if ($LASTEXITCODE -eq 0) { Ok 'Hosting deploy edildi.' } else { Err 'Hosting deploy basarisiz.' }
} else { Info 'Hosting atlandi.' }

# ===========================================================================
#  BITIS
# ===========================================================================
Title 'KURULUM TAMAMLANDI'
Info "Proje        : $project"
Info "Site URL     : $newSite"
Info "Klan         : $newName ($newFull)"
Info "Gonderici    : $mailFrom"
Write-Host ''
Info 'Dogrulama adimlari:'
Info '  1) Siteyi acin ve giris ekraninin logosunu/renklerini kontrol edin.'
Info '  2) Firebase Console > Authentication > Sign-in method > Google''u ETKINLESTIRIN'
Info '     (aksi halde Google ile giris calismaz).'
Info '  3) Firestore + Storage Console''da olusturuldugunu dogrulayin (test modu).'
Info '  4) Site Ayarlari > Tema > "test e-postasi" ile mail gonderimini dogrulayin.'
Write-Host ''
Info 'Not: Ilk acilista admin e-postasi (brand.ts > contact.adminEmail) ile'
Info '     giris yapin; bu hesap otomatik "admin" rolunu alir. Diger kullanicilar'
Info '     "onay bekler" durumunda olur; Yonetim panelinden onaylayin.'
PauseEnd 0


