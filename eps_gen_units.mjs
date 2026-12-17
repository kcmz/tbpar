// eps_gen_units.mjs — k122 /eps cevaplarından birim kataloğunu üretir (src/lib/epsUnits.ts).
// HP = gösterilen toplam sağlık / adet (tüm dosyalarda tam sayı ve tutarlı).
// ord  = sitenin sonuçları listelediği sabit sıra (tüm dosyalardaki ilk görünüm sırası).
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'

const files = readdirSync('eps_data')
  .filter((f) => f.endsWith('.json') && !f.includes('raw') && statSync('eps_data/' + f).size > 0)
  .map((f) => ({ f, n: JSON.parse(readFileSync('eps_data/' + f, 'utf8').replace(/^\uFEFF/, '')).length }))
  .sort((a, b) => b.n - a.n)

const obs = new Map()
const seqs = []
for (const { f } of files) {
  const d = JSON.parse(readFileSync('eps_data/' + f, 'utf8').replace(/^\uFEFF/, ''))
  const seq = d.map((it) => it.name)
  seqs.push(seq)
  for (const it of d) {
    const n = Number(it.count)
    const tot = Number(it.health.replace(/[^0-9]/g, ''))
    if (!obs.has(it.name)) obs.set(it.name, { img: it.img, all: [] })
    obs.get(it.name).all.push({ n, tot })
  }
}

// Sitedeki sonuç sırası bloklar hâlindedir: paralı askerler (sabit liste) → M seviyeleri
// aşağı doğru → G seviyeleri aşağı doğru → S seviyeleri aşağı doğru.
// Bu yüzden sıra = blok ofseti + (seviye farkı) + seviye içi gözlenen sıra.
const names = [...obs.keys()]
const catOf = (n) => (/^G\d/.test(n) ? 'G' : /^S\d/.test(n) ? 'S' : /^M\d/.test(n) ? 'M' : 'merc')
const lvlOf = (n) => (catOf(n) === 'merc' ? 0 : Number(n.match(/^(.)(\d)/)[2]))
const catOffset = { merc: 0, M: 1000, G: 20000, S: 40000 }

// Paralı asker sırası: hepsini içeren en uzun dosyadaki gözlem sırası.
const mercSeq = seqs.find((s) => s.filter((x) => catOf(x) === 'merc').length >= 13) || seqs[0]
const mercOrder = mercSeq.filter((x) => catOf(x) === 'merc')
for (const s of seqs) for (const n of s) if (catOf(n) === 'merc' && !mercOrder.includes(n)) mercOrder.push(n)

// Seviye içi sıra: aynı seviyedeki birimlerin ilk görünüm sırası (dosya büyüklüğüne göre).
const within = {}
for (const s of seqs)
  for (const n of s) {
    if (catOf(n) === 'merc') continue
    const k = catOf(n) + lvlOf(n)
    ;(within[k] ||= [])
    if (!within[k].includes(n)) within[k].push(n)
  }

const order = names.slice().sort((a, b) => {
  const ka = catOf(a) === 'merc' ? catOf(a) + '0' : catOf(a) + lvlOf(a)
  const kb = catOf(b) === 'merc' ? catOf(b) + '0' : catOf(b) + lvlOf(b)
  const oa = catOf(a) === 'merc' ? catOffset.merc + mercOrder.indexOf(a) : catOffset[catOf(a)] + (100 - lvlOf(a)) * 100 + (within[ka]?.indexOf(a) ?? 0)
  const ob = catOf(b) === 'merc' ? catOffset.merc + mercOrder.indexOf(b) : catOffset[catOf(b)] + (100 - lvlOf(b)) * 100 + (within[kb]?.indexOf(b) ?? 0)
  return oa - ob || a.localeCompare(b)
})
console.log('sira bloklara gore olusturuldu: ' + order.length + ' birim')


const rows = []
let maxDev = 0
for (const [name, o] of obs) {
  const best = o.all.reduce((a, b) => (b.n > a.n ? b : a))
  const hp = best.tot / best.n
  for (const a of o.all) maxDev = Math.max(maxDev, Math.abs(a.tot / a.n - hp) / hp)
  const cat = /^G\d/.test(name) ? 'G' : /^S\d/.test(name) ? 'S' : /^M\d/.test(name) ? 'M' : 'merc'
  const lvl = cat === 'merc' ? 0 : Number(name.match(/^(.)(\d)/)[2])
  const tm = /_(flying|mounted|ranged|melee)\.png/.exec(o.img)
  rows.push({
    name,
    hp: Math.round(hp),
    img: o.img.replace('images/', ''),
    cat,
    lvl,
    type: tm ? tm[1] : '',
    ord: order.indexOf(name),
  })
}
rows.sort((a, b) => a.ord - b.ord)
console.log('max HP goreli sapmasi: ' + (maxDev * 100).toFixed(6) + '% | birim: ' + rows.length)


const head = [
  '// Otomatik üretildi: eps_gen_units.mjs — k122 /eps cevaplarından birebir çıkarıldı.',
  '// hp = birim başına can (gösterilen toplam sağlık / adet), img = k122 images/ dosya adı,',
  '// ord = sitedeki sonuç sırası, cat/lvl/type = yığın penceresi hesabı için.',
  'export interface EpsUnit {',
  '  name: string',
  '  hp: number',
  '  img: string',
  '  cat: "G" | "S" | "M" | "merc"',
  '  lvl: number',
  '  type: string',
  '  ord: number',
  '}',
  '',
  'export const EPS_UNITS: EpsUnit[] = [',
]
const body = rows.map(
  (r) =>
    '  { name: ' + JSON.stringify(r.name) +
    ', hp: ' + r.hp +
    ', img: ' + JSON.stringify(r.img) +
    ', cat: ' + JSON.stringify(r.cat) +
    ', lvl: ' + r.lvl +
    ', type: ' + JSON.stringify(r.type) +
    ', ord: ' + r.ord + ' },',
)
writeFileSync('src/lib/epsUnits.ts', head.join('\n') + '\n' + body.join('\n') + '\n]\n')
console.log('yazildi: src/lib/epsUnits.ts')
