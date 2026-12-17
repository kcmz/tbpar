import { readFileSync } from 'node:fs'
const j = JSON.parse(readFileSync('eps_weights.json', 'utf8'))
// kategori ataması: gözlem adından
const cat = (u) => /^G\d/.test(u) ? 'G' : /^S\d/.test(u) ? 'S' : /^M\d/.test(u) ? 'M' : 'merc'
const files = [...new Set(j.obs.map(o => o.f))]
console.log('file'.padEnd(18) + 'L'.padStart(7) + '  Hg/L    Hs/L    Hm/L   Hmerc/L   N(G,S,M,merc)')
for (const f of files) {
  const items = j.obs.filter(o => o.f === f)
  const L = j.L ? j.L[f] : null
  const out = {}
  for (const c of ['G','S','M','merc']) {
    const its = items.filter(o => cat(o.u) === c)
    if (!its.length) { out[c] = null; continue }
    let lo = 0, hi = Infinity
    for (const o of its) { lo = Math.max(lo, o.n * j.hp[o.u]); hi = Math.min(hi, (o.n + 1) * j.hp[o.u]) }
    out[c] = lo < hi ? (lo + hi) / 2 : null
  }
  const n = ['G','S','M','merc'].map(c => items.filter(o => cat(o.u) === c).length).join(',')
  const r = c => out[c] ? (out[c] / L).toFixed(1).padStart(7) : '      -'
  console.log(f.padEnd(18) + String(L).padStart(7) + r('G') + r('S') + r('M') + r('merc') + '   ' + n)
}
