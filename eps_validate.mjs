import { readFileSync } from 'node:fs'
const j = JSON.parse(readFileSync('eps_weights.json', 'utf8'))
let ok = 0, bad = 0, worst = []
for (const o of j.obs) {
  const pred = Math.floor(j.H[o.f] / j.weights[o.u])
  if (pred === o.n) ok++; else { bad++; if (worst.length < 15) worst.push(o.f + ' ' + o.u + ' gercek=' + o.n + ' tahmin=' + pred) }
}
console.log('BIREBIR:' + ok + ' FARKLI:' + bad + ' oran:' + (100 * ok / (ok + bad)).toFixed(1) + '%')
for (const x of worst) console.log('  ' + x)
// agirlik/HP oranlari
const rats = Object.keys(j.weights).map(u => ({ u, r: j.weights[u] / j.hp[u] }))
console.log('w/hp orani min=' + Math.min(...rats.map(r => r.r)).toFixed(3) + ' max=' + Math.max(...rats.map(r => r.r)).toFixed(3))
for (const u of ['G9 PUNISHER','G9 PURIFIER','G9 SMITER','G9 CORAX','G6 HEAVY HALBERDIER','G6 MOUNTED KNIGHT','G6 BATTLE GRIFFIN','S9 LEGITIMIST','S6 VULTURE','M9 KRAKEN II','EPIC MONSTER HUNTER','HIGHLANDER','WYVERN'])
  { const r = rats.find(x => x.u === u); if (r) console.log('  ' + u.padEnd(22) + ' hp=' + j.hp[u] + ' w=' + Math.round(j.weights[u]) + ' w/hp=' + r.r.toFixed(4)) }
