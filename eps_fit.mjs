// eps_fit.mjs - k122 tersine mühendislik: birim ağırlıkları + dosya başına H (HP bütçesi) çıkarımı
// Model: count = floor(H_file / weight_unit). Aralık kesişimi ile iteratif çözüm.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const DEFAULTS = { g: 9, gt: 4, s: 9, st: 4, m: 9, mt: 4, l: 90000 }
const OVERRIDES = {
  sweep_l_20k:{l:20000}, sweep_l_45k:{l:45000}, sweep_l_90k:{l:90000}, sweep_l_180k:{l:180000},
  t2_l_5k:{l:5000}, t2_l_10k:{l:10000}, t2_l_15k:{l:15000}, t2_l_25k:{l:25000}, t2_l_30k:{l:30000}, t2_l_35k:{l:35000}, t2_l_40k:{l:40000}, t2_l_50k:{l:50000},
  t2_tier_1:{gt:1,st:1,mt:1}, t2_tier_2:{gt:2,st:2,mt:2}, t2_tier_3:{gt:3,st:3,mt:3},
  t2_lvl_555:{g:5,s:5,m:5}, t2_lvl_g5:{g:5}, t2_lvl_m5:{m:5},
  t3_t44_hi11:{gt:1,st:1,mt:1}, t3_g44_s44_m43:{mt:3}, t3_g44_s44_m42:{mt:2}, t3_g44_s44_m41:{mt:1},
  t3_low_l1k:{g:1,s:1,m:3,l:1000}, t3_low_l5k:{g:1,s:1,m:3,l:5000}, t3_low_g2:{g:2,s:9,l:90000}, t3_low_g8:{g:8,l:90000},
  t3_mix_g1s4m4:{gt:1}, t3_mix_g2s4m4:{gt:2}, t3_mix_g3s4m4:{gt:3},
  t4_g7t4:{g:7}, t4_g7t1:{g:7,gt:1}, t4_g7t2:{g:7,gt:2}, t4_g6t4:{g:6}, t4_g6t1:{g:6,gt:1}, t4_s3:{st:3}, t4_s1:{st:1}, t4_g4s1:{gt:4,st:1}, t4_g1s4:{gt:1,st:4},
  t5_mt4_45k:{l:45000}, t5_mt4_50k:{l:50000}, t5_mt4_60k:{l:60000}, t5_mt4_70k:{l:70000}, t5_mt4_80k:{l:80000}, t5_mt4_120k:{l:120000}, t5_mt4_150k:{l:150000},
  t5_mt1_5k:{mt:1,l:5000}, t5_mt1_10k:{mt:1,l:10000}, t5_mt1_15k:{mt:1,l:15000}, t5_mt1_20k:{mt:1,l:20000}, t5_mt1_25k:{mt:1,l:25000}, t5_mt1_30k:{mt:1,l:30000},
  t6_mt2:{mt:2}, t6_mt3:{mt:3}, t6_s7_5k:{l:5000}, t6_s7_10k:{l:10000}, t6_wind_m8_10k:{m:8,l:10000}, t6_wind_m8_25k:{m:8,l:25000},
  t7_mt1_m8_10k:{m:8,mt:1,l:10000}, t7_mt1_m8_30k:{m:8,mt:1,l:30000}, t7_mt1_m7_30k:{m:7,mt:1,l:30000}, t7_mt1_m6_30k:{m:6,mt:1,l:30000},
  t7_g8_l5k:{g:8,l:5000}, t7_g8_l10k:{g:8,l:10000}, t7_g7_l5k:{g:7,l:5000}, t7_g7_l20k:{g:7,l:20000}, t7_s8_l5k:{s:8,l:5000}, t7_s8_l10k:{s:8,l:10000},
  t8_mt1_90k:{mt:1}, t8_mt1_30k:{mt:1,l:30000}, t8_mt1_40k:{mt:1,l:40000}, t8_mt1_50k:{mt:1,l:50000}, t8_mt1_60k:{mt:1,l:60000}, t8_mt1_70k:{mt:1,l:70000}, t8_mt1_80k:{mt:1,l:80000}, t8_mt1_120k:{mt:1,l:120000}, t8_mt1_150k:{mt:1,l:150000}, t8_mt1_200k:{mt:1,l:200000},
}
const files = readdirSync('eps_data').filter(f => f.endsWith('.json') && !f.includes('raw') && OVERRIDES[f.replace('.json','')]).map(f => f.replace('.json',''))
const obs = [] // {file, name, count, hp}
for (const key of files) {
  const d = JSON.parse(readFileSync('eps_data/' + key + '.json', 'utf8').replace(/^\uFEFF/, ''))
  for (const it of d) obs.push({ file: key, name: it.name, count: Number(it.count), hp: Number(it.health.replace(/[^0-9.]/g, '')) / Number(it.count) })
}
const units = [...new Set(obs.map(o => o.name))]
const byUnit = Object.fromEntries(units.map(u => [u, obs.filter(o => o.name === u)]))
const byFile = Object.fromEntries(files.map(f => [f, obs.filter(o => o.file === f)]))
// 1) HP tutarlılık kontrolü
let hpBad = 0
for (const u of units) { const s = new Set(byUnit[u].map(o => o.hp.toFixed(2))); if (s.size > 1) { hpBad++; if (hpBad < 8) console.log('HP tutarsiz:', u, [...s].slice(0, 4)) } }
console.log('dosya:' + files.length + ' birim:' + units.length + ' HP tutarsiz:' + hpBad)
// 2) ağırlık başlangıcı: w = HP
const w = Object.fromEntries(units.map(u => [u, byUnit[u][0].hp]))
const H = Object.fromEntries(files.map(f => [f, Math.max(...byFile[f].map(o => o.count * w[o.name]))]))
for (let iter = 0; iter < 60; iter++) {
  for (const u of units) { let lo = 0, hi = Infinity
    for (const o of byUnit[u]) { const h = H[o.file]; lo = Math.max(lo, h / (o.count + 1)); hi = Math.min(hi, h / o.count) }
    if (lo < hi) w[u] = (lo + hi) / 2 }
  for (const f of files) { let lo = 0, hi = Infinity
    for (const o of byFile[f]) { lo = Math.max(lo, o.count * w[o.name]); hi = Math.min(hi, (o.count + 1) * w[o.name]) }
    if (lo < hi) H[f] = (lo + hi) / 2 }
}
writeFileSync('eps_weights.json', JSON.stringify({ weights: w, H, L: Object.fromEntries(files.map(f => [f, { ...DEFAULTS, ...OVERRIDES[f] }.l])), cfg: OVERRIDES, hp: Object.fromEntries(units.map(u => [u, byUnit[u][0].hp])), obs: obs.map(o => ({ f: o.file, u: o.name, n: o.count })) }))
const narrow = units.filter(u => { let lo = 0, hi = Infinity; for (const o of byUnit[u]) { lo = Math.max(lo, H[o.file] / (o.count + 1)); hi = Math.min(hi, H[o.file] / o.count) } return hi / lo < 1.01 }).length
console.log('dar aralikli birim:' + narrow + '/' + units.length)
console.log('ornek HP/w HP-orani:')
for (const u of units.slice(0, 0)) console.log(u)
for (const u of ['G6 HEAVY HALBERDIER','G6 HEAVY ARBALASTER','G6 MOUNTED KNIGHT','G6 BATTLE GRIFFIN','S6 VULTURE','S9 LEGITIMIST','G9 PUNISHER','G9 PURIFIER','G9 SMITER','G9 CORAX','M9 KRAKEN II','EPIC MONSTER HUNTER','HIGHLANDER','QUICKSAND','WYVERN','WARREAGAL'])
  console.log(' ', u.padEnd(22), 'hp=' + byUnit[u]?.[0]?.hp, 'w=' + Math.round(w[u]), 'w/hp=' + (w[u] / byUnit[u]?.[0]?.hp).toFixed(4))
console.log('H/L:')
for (const f of files) console.log(' ', f.padEnd(18), 'L=' + String({...DEFAULTS, ...OVERRIDES[f]}.l).padStart(7), 'H=' + Math.round(H[f]).toString().padStart(11), 'H/L=' + (H[f] / {...DEFAULTS, ...OVERRIDES[f]}.l).toFixed(2))
