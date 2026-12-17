// eps_gen_calib.mjs — eps_data örneklerinden YERLEŞİK kalibrasyon paketini üretir.
// Üretilen dosya: src/lib/epsDefaultCalib.ts → ⚡ Yerel Epic Stack sekmesi hiçbir kullanıcının
// "önce k122'den bir kez hesaplamasına" gerek kalmadan açılışta çalışır.
// Her örnek için kendisi de doğrular: yerleşik paketten üretilen sonuç, oracle cevabıyla
// birebir değilse çıkış kodu 1 döner (eps:check zincirine bağlıdır).
import { readFileSync, readdirSync, statSync, writeFileSync, rmSync } from 'node:fs'
import { build } from 'esbuild'

const OUT = 'src/lib/epsDefaultCalib.ts'
const SRC = ['src/lib/epsLocalCalc.ts', 'src/lib/epsUnits.ts']
const BUNDLE = 'tmp_epsEngine.mjs'
const newestSrc = Math.max(...SRC.map((f) => statSync(f).mtimeMs))
if (!existsSync(BUNDLE) || statSync(BUNDLE).mtimeMs < newestSrc) {
  await build({ entryPoints: ['src/lib/epsLocalCalc.ts'], bundle: true, format: 'esm', outfile: BUNDLE, logLevel: 'silent' })
}
const { deriveEpsCalib, calcEpsLocal, epsConfigKey, EPS_UNITS } = await import('./' + BUNDLE)

function existsSync(p) {
  try {
    statSync(p)
    return true
  } catch {
    return false
  }
}

const DEFAULTS = { g: '9', gt: '4', s: '9', st: '4', m: '9', mt: '4', l: '90000' }
const O = JSON.parse(readFileSync('eps_weights.json', 'utf8').replace(/^\uFEFF/, '')).cfg

/** key -> Map(L -> örnek) */
const pack = new Map()
let ornek = 0
const sorunlar = []

for (const f of readdirSync('eps_data')
  .filter((x) => x.endsWith('.json') && !x.includes('raw') && statSync('eps_data/' + x).size > 0)
  .sort()) {
  const key = f.replace('.json', '')
  if (!O[key]) continue // eps_weights altında karşılığı yoksa yapılandırması bilinmiyor → atla
  const items = JSON.parse(readFileSync('eps_data/' + f, 'utf8').replace(/^\uFEFF/, ''))
  const cfg = {
    ...DEFAULTS,
    ...Object.fromEntries(Object.entries({ ...DEFAULTS, ...O[key] }).map(([k, v]) => [k, String(v)])),
  }
  const calib = deriveEpsCalib(items, Number(cfg.l))
  if (!calib) {
    sorunlar.push(key + ': güvenilmez veri (katalogda olmayan birim?)')
    continue
  }

  // Paket üzerinden birebir doğrulama
  const local = calcEpsLocal(cfg, calib)
  const b = JSON.stringify(items.map((i) => ({ name: i.name, health: i.health, img: i.img, count: i.count })))
  if (JSON.stringify(local) !== b) {
    sorunlar.push(key + ': yerleşik paket oracle ile birebir eşleşmedi')
    continue
  }

  const ck = epsConfigKey(cfg)
  if (!pack.has(ck)) pack.set(ck, new Map())
  pack.get(ck).set(calib.l, calib) // aynı (config, L) son okunan kazanır
  ornek++
}

// Paket tamam — yerleşik dosyayı üret
if (sorunlar.length || ornek === 0) {
  console.error('YERLEŞİK PAKET ÜRETİLEMEDİ:')
  for (const s of sorunlar) console.error(' - ' + s)
  rmSync(BUNDLE, { force: true })
  process.exit(1)
}

const keys = [...pack.keys()].sort()
const lines = keys.map(
  (k) =>
    '  ' +
    JSON.stringify(k) +
    ': ' +
    JSON.stringify([...pack.get(k).values()].sort((a, b) => a.l - b.l)) +
    ',',
)
const ts = [
  '// OTO-ÜRETİLDİ — `npm run eps:calib` ile yeniden oluşturulur (kaynak: eps_data/*.json).',
  '// Yerleşik Epic Stack kalibrasyonu: ⚡ Yerel sekme, kullanıcının önceden k122.net\'den',
  '// hesaplamasına gerek olmadan açılışta çalışır. Bu veri yalnızca uygulamaya gömülüdür;',
  "// Firebase'e YAZILMAZ (kullanıcı örnekleri ayrı olarak calc/{uid}.epsCalib altında durur).",
  "import type { EpsCalib } from './epsLocalCalc'",
  '',
  '/** configKey (g-gt-s-st-m-mt) → o yapılandırmada bilinen L örnekleri (artan sırada) */',
  'export const EPS_DEFAULT_CALIB: Record<string, EpsCalib[]> = {',
  ...lines,
  '}',
  '',
  `export const EPS_DEFAULT_CALIB_CONFIGS = ${keys.length}`,
  `export const EPS_DEFAULT_CALIB_SAMPLES = ${ornek}`,
  '',
].join('\n')
writeFileSync(OUT, ts)
rmSync(BUNDLE, { force: true })

console.log(
  'yerlestirilen kalibrasyon: ' + ornek + ' ornek / ' + keys.length + ' yapilandirma -> ' + OUT,
)

