// eps_local_validate.mjs — yerel motoru (src/lib/epsLocalCalc.ts) tüm toplanan k122 cevaplarıyla doğrular.
// Motor bundle'ı (tmp_epsEngine.mjs) gerekirse kendisi derlenir, sonunda silinir.
import { readFileSync, readdirSync, statSync, existsSync, rmSync } from 'node:fs'
import { build } from 'esbuild'

const SRC = ['src/lib/epsLocalCalc.ts', 'src/lib/epsUnits.ts']
const BUNDLE = 'tmp_epsEngine.mjs'
const newestSrc = Math.max(...SRC.map((f) => statSync(f).mtimeMs))
if (!existsSync(BUNDLE) || statSync(BUNDLE).mtimeMs < newestSrc) {
  await build({ entryPoints: ['src/lib/epsLocalCalc.ts'], bundle: true, format: 'esm', outfile: BUNDLE, logLevel: 'silent' })
}
const { deriveEpsCalib, calcEpsLocal, EPS_UNITS } = await import('./' + BUNDLE)

const DEFAULTS = { g: '9', gt: '4', s: '9', st: '4', m: '9', mt: '4', l: '90000' }
const O = JSON.parse(readFileSync('eps_weights.json', 'utf8')).cfg

let ayni = 0, farkli = 0, guvenilmez = 0
const ornek = []
for (const f of readdirSync('eps_data').filter((x) => x.endsWith('.json') && !x.includes('raw') && statSync('eps_data/' + x).size > 0)) {
  const key = f.replace('.json', '')
  if (!O[key]) continue
  const items = JSON.parse(readFileSync('eps_data/' + f, 'utf8').replace(/^\uFEFF/, ''))
  const cfg = { ...DEFAULTS, ...Object.fromEntries(Object.entries({ ...DEFAULTS, ...O[key] }).map(([k, v]) => [k, String(v)])) }
  const calib = deriveEpsCalib(items, Number(cfg.l))
  if (!calib) {
    guvenilmez++
    const unknown = items.filter((i) => !EPS_UNITS.find((u) => u.name === i.name)).map((i) => i.name)
    if (ornek.length < 12) ornek.push('GUvenilmez ' + key + (unknown.length ? ' | katalogda yok: ' + unknown.join(', ') : ' | beklenmeyen veri'))
    continue
  }
  const local = calcEpsLocal(cfg, calib)
  const a = JSON.stringify(local)
  const b = JSON.stringify(items.map((i) => ({ name: i.name, health: i.health, img: i.img, count: i.count })))
  if (a === b) ayni++
  else {
    farkli++
    if (ornek.length < 12) {
      const sn = items.map((x) => x.name)
      const ln = local.map((x) => x.name)
      const eksik = sn.filter((x) => !ln.includes(x))
      const fazla = ln.filter((x) => !sn.includes(x))
      const adetFark = ln
        .map((x) => [x, local.find((y) => y.name === x).count, items.find((y) => y.name === x)?.count])
        .filter(([, a2, b2]) => a2 !== b2)
        .map(([x, a2, b2]) => x + ' local=' + a2 + ' site=' + b2)
      const sirali = eksik.length === 0 && fazla.length === 0 && adetFark.length === 0
      ornek.push(
        'FARK ' + key +
          (sirali ? ' | SIRF SIRA' : '') +
          (eksik.length ? ' | eksik: ' + eksik.join(',') : '') +
          (fazla.length ? ' | fazla: ' + fazla.join(',') : '') +
          (adetFark.length ? ' | adet: ' + adetFark.slice(0, 6).join('; ') : ''),
      )
    }
  }
}
console.log('BIREBIR dosya: ' + ayni + ' | farkli: ' + farkli + ' | guvenilmez: ' + guvenilmez)
for (const o of ornek) console.log(o)
rmSync(BUNDLE, { force: true })
if (farkli || guvenilmez || ayni === 0) {
  console.error('YEREL MOTOR SITEDEN FARKLI — yeni örnek toplayıp npm run eps:gen çalıştırın.')
  process.exit(1)
}

