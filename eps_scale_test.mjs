// eps_scale_test.mjs - Ayni config, farkli L: kategori butcesi H(L) ~ L orantili mi? Tam sayi dogrulamasi.
import { readFileSync } from 'node:fs'
const j = JSON.parse(readFileSync('eps_weights.json', 'utf8'))
const catOf = (u) => /^G\d/.test(u) ? 'G' : /^S\d/.test(u) ? 'S' : /^M\d/.test(u) ? 'M' : 'merc'
const grp = (u) => catOf(u) === 'G' ? 'G' + u.match(/^G(\d)/)[1] : catOf(u)
const sets = { mt1: ['t8_mt1_30k','t8_mt1_40k','t8_mt1_50k','t8_mt1_60k','t8_mt1_70k','t8_mt1_80k','t8_mt1_90k','t8_mt1_120k','t8_mt1_150k','t8_mt1_200k'], mt4: ['t5_mt4_45k','t5_mt4_50k','t5_mt4_60k','t5_mt4_70k','t5_mt4_80k','t5_mt4_120k','t5_mt4_150k'] }
const obsOf = (f) => j.obs.filter(o => o.f === f)
const hOf = (f) => Math.max(...obsOf(f).map(o => o.n * j.hp[o.u]))  // gorunen toplam HP = n*hp
for (const [name, list] of Object.entries(sets)) {
  const ref = 't8_mt1_90k' in j.obs.find ? (name === 'mt1' ? 't8_mt1_90k' : 't5_mt4_90k') : null
  const refF = list.includes('t8_mt1_90k') ? 't8_mt1_90k' : 't6_mt2'
  const refL = j.L[refF]
  // referans: grup bazli gorunen HP (en buyuk n*hp = H tahmini)
  const refH = {}
  for (const o of obsOf(refF)) { const k = grp(o.u); refH[k] = Math.max(refH[k] || 0, o.n * j.hp[o.u]) }
  let ok = 0, bad = 0, ex = []
  for (const f of list) {
    if (f === refF) continue
    const L = j.L[f]
    for (const o of obsOf(f)) {
      const k = grp(o.u)
      const H = refH[k] * L / refL
      const p = Math.floor(H / j.hp[o.u])
      if (p === o.n) ok++; else { bad++; if (ex.length < 8) ex.push(f + ' ' + o.u + ' g=' + o.n + ' p=' + p) }
    }
  }
  console.log('[' + name + '] ref=' + refF + ' oransal olcekleme: birebir=' + ok + ' farkli=' + bad + ' oran=' + (100 * ok / (ok + bad)).toFixed(1) + '%')
  for (const e of ex) console.log('   ' + e)
  console.log('  ref grup HP/L degerleri: ' + Object.entries(refH).map(([k, v]) => k + '=' + (v / refL).toFixed(1)).join(' '))
}
