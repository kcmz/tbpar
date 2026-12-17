import { readFileSync, readdirSync, statSync, rmSync } from 'node:fs'
import { build } from 'esbuild'
await build({ entryPoints: ['src/lib/epsLocalCalc.ts'], bundle: true, format: 'esm', outfile: 'tmp_flow.mjs', logLevel: 'silent' })
const { deriveEpsCalib, calcEpsLocal, epsConfigKey, epsExactSample } = await import('./tmp_flow.mjs')
await build({ entryPoints: ['src/lib/epsDefaultCalib.ts'], bundle: true, format: 'esm', outfile: 'tmp_calib.mjs', logLevel: 'silent' })
const { EPS_DEFAULT_CALIB } = await import('./tmp_calib.mjs')
const DEFAULTS = { g: '9', gt: '4', s: '9', st: '4', m: '9', mt: '4', l: '90000' }
const O = JSON.parse(readFileSync('eps_weights.json', 'utf8')).cfg
const dir = readdirSync('eps_data').filter((x) => x.endsWith('.json') && !x.includes('raw') && statSync('eps_data/' + x).size > 0)
let test = 0, hitOk = 0, missOk = 0, builtInOk = 0
const cache = {}
for (const f of dir) {
  const id = f.replace('.json', '')
  if (!O[id]) continue
  const items = JSON.parse(readFileSync('eps_data/' + f, 'utf8').replace(/^\uFEFF/, ''))
  const values = { ...DEFAULTS, ...Object.fromEntries(Object.entries({ ...DEFAULTS, ...O[id] }).map(([k, v]) => [k, String(v)])) }
  const l = Number(values.l)
  const key = epsConfigKey(values)
  test++
  const oracle = JSON.stringify(items.map((i) => ({ name: i.name, health: i.health, img: i.img, count: i.count })))
  // 0) YERLEŞİK paket: kullanıcı hiçbir şey biriktirmeden ilk denemede birebir üretmeli
  const builtIn = (EPS_DEFAULT_CALIB[key] ?? []).find((s) => s.l === l)
  if (builtIn && JSON.stringify(calcEpsLocal(values, builtIn)) === oracle) builtInOk++
  // 1) yerel deneme
  const hit = epsExactSample(cache[key] ?? [], l)
  if (!hit) {
    const sample = deriveEpsCalib(items, l)
    if (!sample) continue
    cache[key] = [...(cache[key] ?? []), sample]
  } else {
    const local = calcEpsLocal(values, hit)
    if (JSON.stringify(local) === oracle) hitOk++
  }
  // 2) ayni yapilandirma + farkli L -> yerel deneme isabet etmemeli (oracle'a dusecek)
  if (epsExactSample(cache[key] ?? [], l + 1) == null) missOk++
}
console.log('deneme: ' + test + ' | yerel isabet + birebir sonuc: ' + hitOk + ' | yeni L icin dogru sekilde ag fallback: ' + missOk)
console.log('yerlesik paket ilk denemede birebir: ' + builtInOk + '/' + test)
console.log('kalibrasyon boyutu: ' + JSON.stringify(cache).length + ' bayt (' + Object.keys(cache).length + ' yapilandirma)')
rmSync('tmp_flow.mjs', { force: true })
rmSync('tmp_calib.mjs', { force: true })

