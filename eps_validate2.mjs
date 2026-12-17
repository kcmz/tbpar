import { readFileSync } from 'node:fs'
const j = JSON.parse(readFileSync('eps_weights.json', 'utf8'))
const catOf = (u) => /^G\d/.test(u) ? 'G' : /^S\d/.test(u) ? 'S' : /^M\d/.test(u) ? 'M' : 'merc'
const files = [...new Set(j.obs.map(o => o.f))]
let ok = 0, bad = 0, empty = 0, ex = []
for (const f of files) {
  for (const C of ['G','S','M','merc']) {
    const its = j.obs.filter(o => o.f === f && catOf(o.u) === C)
    if (!its.length) continue
    let lo = 0, hi = Infinity
    for (const o of its) { lo = Math.max(lo, o.n * j.hp[o.u]); hi = Math.min(hi, (o.n + 1) * j.hp[o.u]) }
    if (lo >= hi) { empty++; if (ex.length < 6) ex.push('KESISIM YOK: ' + f + ' ' + C); continue }
    const H = (lo + hi) / 2
    for (const o of its) { const p = Math.floor(H / j.hp[o.u]); if (p === o.n) ok++; else { bad++; if (ex.length < 14) ex.push(f + ' ' + o.u + ' g=' + o.n + ' p=' + p) } }
  }
}
console.log('kategori-ici ADET birebir:' + ok + '  farkli:' + bad + '  bos-kategori:' + empty + '  oran:' + (100 * ok / (ok + bad)).toFixed(2) + '%')
for (const e of ex) console.log('  ' + e)
