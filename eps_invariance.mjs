import { readFileSync, readdirSync, statSync } from 'node:fs'
import { build } from 'esbuild'
await build({ entryPoints: ['src/lib/epsLocalCalc.ts'], bundle: true, format: 'esm', outfile: 'tmp_inv.mjs', logLevel: 'silent' })
const { deriveEpsCalib, calcEpsLocal, epsConfigKey } = await import('./tmp_inv.mjs')
import { rmSync } from 'node:fs'
const DEFAULTS = { g: '9', gt: '4', s: '9', st: '4', m: '9', mt: '4', l: '90000' }
const O = JSON.parse(readFileSync('eps_weights.json', 'utf8')).cfg
const byL = new Map()
for (const f of readdirSync('eps_data').filter((x) => x.endsWith('.json') && !x.includes('raw') && statSync('eps_data/' + x).size > 0)) {
  const key = f.replace('.json', '')
  if (!O[key]) continue
  const items = JSON.parse(readFileSync('eps_data/' + f, 'utf8').replace(/^\uFEFF/, ''))
  const cfg = { ...DEFAULTS, ...Object.fromEntries(Object.entries({ ...DEFAULTS, ...O[key] }).map(([k, v]) => [k, String(v)])) }
  const c = deriveEpsCalib(items, Number(cfg.l))
  if (!c) continue
  const k = epsConfigKey(cfg)
  if (!byL.has(c.l)) byL.set(c.l, [])
  byL.get(c.l).push({ key: k, cfgKey: key, u: c.u })
  // ayni configKey+L farkli dosya varsa da karsilastirilabilir
  void cfg; void calcEpsLocal
}
let cift = 0, uyusmaz = 0, ornek = []
for (const [l, list] of byL) {
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const A = list[i], B = list[j]
      if (A.key === B.key && A.cfgKey === B.cfgKey) continue
      const shared = Object.keys(A.u).filter((n) => B.u[n] !== undefined)
      if (shared.length === 0) continue
      cift++
      const diff = shared.filter((n) => A.u[n] !== B.u[n])
      if (diff.length) {
        uyusmaz++
        if (ornek.length < 10) ornek.push('L=' + l + ' ' + A.key + ' vs ' + B.key + ' -> ' + diff.slice(0, 4).map((n) => n + ': ' + A.u[n] + '/' + B.u[n]).join(', '))
      }
    }
}
console.log('eslesen L sayisi: ' + [...byL.values()].filter((v) => v.length > 1).length + ' | karsilastirilan cif: ' + cift + ' | bütçe uyusmazligi: ' + uyusmaz)
for (const o of ornek) console.log(o)
rmSync('tmp_inv.mjs', { force: true })
