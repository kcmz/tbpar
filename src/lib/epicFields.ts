// Epic Army Stacking Calculator — totalcalculator.org/epic.php formunun birebir eşlemesi.
// Alan adları, etiketleri ve varsayılanları kaynak sayfadan alınmıştır (oyun terimleri çevrilmez).
// computeVisibility(), kaynak sayfanın update() script'inin portudur: hangi satırın/alanın
// gizli olduğunu hesaplar; sanitizeValues() de submit öncesi kaynaktaki gibi gizli/0 alanları
// query'den çıkarır (kaynakta bu alanlar disabled edilir).

export type Values = Record<string, string>

export interface FieldPair {
  name: string
  label: string
}

export const LEVEL_OPTIONS: Record<string, [string, string][]> = {
  g: Array.from({ length: 9 }, (_, i) => [`g${9 - i}`, `G${9 - i}`] as [string, string]),
  s: Array.from({ length: 9 }, (_, i) => [`s${9 - i}`, `S${9 - i}`] as [string, string]),
  m: [
    ...Array.from({ length: 7 }, (_, i) => [`m${9 - i}`, `M${9 - i}`] as [string, string]),
    ['mx', 'M0'],
  ],
  c: Array.from({ length: 9 }, (_, i) => [`c${9 - i}`, `C${9 - i}`] as [string, string]),
}

export const MISSING_G: FieldPair[] = [
  { name: 'lgm', label: 'Melee' },
  { name: 'lga', label: 'Ranged' },
  { name: 'lgr', label: 'Mounted' },
  { name: 'lgf', label: 'Flying' },
]

export const MISSING_S: FieldPair[] = [
  { name: 'lsm', label: 'Melee' },
  { name: 'lsa', label: 'Ranged' },
  { name: 'lsr', label: 'Mounted' },
  { name: 'lsf', label: 'Flying' },
]

// Zorunlu bonuslar — key, kaynaktaki <tr id="row-*"> ile aynıdır (gizleme mantığı için)
export const BONUS_ROWS: { key: string; fields: FieldPair[] }[] = [
  { key: 'gm-main', fields: [{ name: 'gsm', label: 'G Melee S' }, { name: 'ghm', label: 'G Melee H' }] },
  { key: 'gm-dd', fields: [{ name: 'gddm', label: 'G Melee DD' }, { name: 'gssm', label: 'G Melee SS' }] },
  { key: 'ga', fields: [{ name: 'gsa', label: 'G Ranged S' }, { name: 'gha', label: 'G Ranged H' }] },
  { key: 'gr', fields: [{ name: 'gsr', label: 'G Mounted S' }, { name: 'ghr', label: 'G Mounted H' }] },
  { key: 'sm2', fields: [{ name: 'ssm', label: 'S Melee S' }, { name: 'shm', label: 'S Melee H' }] },
  { key: 'sm2-dd', fields: [{ name: 'sddm', label: 'S Melee DD' }, { name: 'sssm', label: 'S Melee SS' }] },
  { key: 'mm', fields: [{ name: 'msm', label: 'M Melee S' }, { name: 'mhm', label: 'M Melee H' }] },
  { key: 'mm-dd', fields: [{ name: 'mddm', label: 'M Melee DD' }, { name: 'mssm', label: 'M Melee SS' }] },
  { key: 'mr', fields: [{ name: 'msr', label: 'M Mounted S' }, { name: 'mhr', label: 'M Mounted H' }] },
  { key: 'mr-dd', fields: [{ name: 'mddr', label: 'M Mounted DD' }, { name: 'mssr', label: 'M Mounted SS' }] },
  { key: 'sf', fields: [{ name: 'ssf', label: 'Vulture S' }, { name: 'shf', label: 'Vulture H' }] },
  { key: 'gf', fields: [{ name: 'gsf', label: 'Corax S' }, { name: 'ghf', label: 'Corax H' }] },
  { key: 'mf', fields: [{ name: 'msf', label: 'M Flying S' }, { name: 'mhf', label: 'M Flying H' }] },
  { key: 'gm', fields: [{ name: 'gms', label: 'Griffin S' }, { name: 'gmh', label: 'Griffin H' }] },
  { key: 'gm-dd2', fields: [{ name: 'gmdd', label: 'Griffin DD' }, { name: 'gmss', label: 'Griffin SS' }] },
  { key: 'sm', fields: [{ name: 'sms', label: 'Royal Lion S' }, { name: 'smh', label: 'Royal Lion H' }] },
  { key: 'sm-dd', fields: [{ name: 'smdd', label: 'Royal Lion DD' }, { name: 'smss', label: 'Royal Lion SS' }] },
]

export const OPTIONAL_ROWS: { key: string; fields: FieldPair[] }[] = [
  { key: 'emh', fields: [{ name: 'gos', label: 'EMH S' }, { name: 'goh', label: 'EMH H' }] },
  { key: 'c', fields: [{ name: 'cs', label: 'C S' }, { name: 'ch', label: 'C H' }] },
  { key: 'c-dd', fields: [{ name: 'cdd', label: 'C DD' }, { name: 'css', label: 'C SS' }] },
  { key: 'extra', fields: [{ name: 'extras', label: 'Extra army S' }, { name: 'extrah', label: 'Extra army H' }] },
]

// Paralı askerler — kaynaktaki merc1..merc4 tabloları (G seviyesine göre tek tablo gösterilir)
export const MERC_TABLES: { key: string; gMax: number; fields: FieldPair[] }[] = [
  {
    key: 'merc1',
    gMax: 2,
    fields: [
      { name: 'cyclops', label: 'Cyclops' },
      { name: 'ifrit', label: 'Ifrit' },
      { name: 'scorpion-rider', label: 'Scorpion Rider' },
      { name: 'zombie', label: 'Giant Zombie' },
      { name: 'scorpion', label: 'Scorpion' },
      { name: 'hunter5', label: 'Epic Monster Hunter V' },
      { name: 'marksman5', label: 'Swift Marksman' },
    ],
  },
  {
    key: 'merc2',
    gMax: 4,
    fields: [
      { name: 'dendroid', label: 'Dendroid' },
      { name: 'shedu6', label: 'Shedu VI' },
      { name: 'golem', label: 'Bone Golem' },
      { name: 'death-chariot', label: 'Death Chariot' },
      { name: 'sphynx6', label: 'Sphynx VI' },
      { name: 'trebuchet', label: 'Trebuchet' },
      { name: 'chariot6', label: 'Chariot VI' },
      { name: 'rhino6', label: 'Rhino rider VI' },
      { name: 'hunter6', label: 'Epic Monster Hunter VI' },
      { name: 'anteater6', label: 'Combat Anteater VI' },
      { name: 'defender6', label: 'Chitinous Defender VI' },
      { name: 'arbalester6', label: 'Arbalester VI' },
      { name: 'knight6', label: 'Knight VI' },
      { name: 'legionary6', label: 'Legionary VI' },
      { name: 'trailseeker6', label: 'Trailseeker VI' },
      { name: 'wasp-man6', label: 'Wasp-Man VI' },
      { name: 'stalker6', label: 'Grim Stalker VI' },
    ],
  },
  {
    key: 'merc3',
    gMax: 5,
    fields: [
      { name: 'fire-lord', label: 'Fire Lord' },
      { name: 'sandworm', label: 'Sandworm' },
      { name: 'cursed-dragon', label: 'Cursed Dragon' },
      { name: 'life-dragon', label: 'Life Dragon' },
      { name: 'overlord', label: 'Overlord' },
      { name: 'golden-dragon', label: 'Golden Dragon' },
      { name: 'lightning-lord', label: 'Lightning Lord' },
      { name: 'sea-lord', label: 'Sea Lord' },
      { name: 'shedu7', label: 'Shedu VII' },
      { name: 'sphynx7', label: 'Sphynx VII' },
      { name: 'jungle-king', label: 'Jungle King' },
      { name: 'palintone', label: 'Palintone' },
      { name: 'chariot7', label: 'Chariot VII' },
      { name: 'rhino7', label: 'Rhino rider VII' },
      { name: 'hunter7', label: 'Epic Monster Hunter VII' },
      { name: 'anteater7', label: 'Combat Anteater VII' },
      { name: 'defender7', label: 'Chitinous Defender VII' },
      { name: 'arbalester7', label: 'Arbalester VII' },
      { name: 'knight7', label: 'Knight VII' },
      { name: 'legionary7', label: 'Legionary VII' },
      { name: 'trailseeker7', label: 'Trailseeker VII' },
      { name: 'wasp-man7', label: 'Wasp-Man VII' },
      { name: 'stalker7', label: 'Grim Stalker VII' },
    ],
  },
  {
    key: 'merc4',
    gMax: 9,
    fields: [
      { name: 'wyvern', label: 'Wyvern' },
      { name: 'warden', label: 'Warden' },
      { name: 'cannoneer', label: 'Eternal Cannoneer' },
      { name: 'salamander', label: 'Demonic Salamander' },
      { name: 'warregal2', label: 'Warregal II' },
      { name: 'jago2', label: 'Jago II' },
      { name: 'ariel2', label: 'Ariel II' },
      { name: 'superior-hunter2', label: 'Superior Epic Monster Hunter II' },
      { name: 'quicksand2', label: 'Quicksand II' },
      { name: 'galloper2', label: 'Galloper II' },
      { name: 'anteater9', label: 'Combat Anteater Leader II' },
      { name: 'defender9', label: 'Chitinous Defender Leader II' },
      { name: 'highlander2', label: 'Highlander II' },
      { name: 'slavic2', label: 'Slavic Warrior II' },
      { name: 'pounder2', label: 'Pounder II' },
      { name: 'scarface2', label: 'Scarface II' },
      { name: 'wasp-man9', label: 'Wasp-Man II' },
      { name: 'stalker9', label: 'Grim Stalker II' },
    ],
  },
]

// Katapult satırları — merc tablolarının içinde, showCat koşuluna göre gizlenir
export const CAT_ROWS: { name: string; table: string; key: string }[] = [
  { name: 'scorpion', table: 'merc1', key: 'cat5' },
  { name: 'trebuchet', table: 'merc2', key: 'cat6' },
  { name: 'palintone', table: 'merc3', key: 'cat7' },
  { name: 'ariel2', table: 'merc4', key: 'cat9' },
]


export const GENERAL_NUMBERS: FieldPair[] = [
  { name: 'leadership', label: 'Leadership' },
  { name: 'authority', label: 'Authority' },
  { name: 'dominance', label: 'Dominance' },
]

export const ENEMY_OPTIONS: [string, string][] = [
  ['arachne', 'Arachne'],
  ['jormungandr', 'Jörmungandr'],
  ['player', 'Player 1v1'],
  ['other', 'Other'],
]

export const STACK_TYPES: FieldPair[] = [
  { name: 'om', label: 'Melee' },
  { name: 'of', label: 'Flying' },
  { name: 'oa', label: 'Ranged' },
  { name: 'or', label: 'Mounted' },
]

export const HEDGE_OPTIONS: [string, string][] = [
  ['no', 'no'],
  ['medium', 'medium'],
  ['full', 'full'],
]

export const MM_OPTIONS: [string, string][] = [
  ['i', 'Unstacked individual limits'],
  ['c', 'Stacked last up to custom counts'],
]

// Sayısal alan adları — kaynakta submit anında value 0/boş ise disabled edilir (query'ye girmez)
export const NUMERIC_FIELDS: Set<string> = new Set([
  'epics', 'leadership', 'authority', 'dominance', 'gst', 'sst', 'mst', 'cst',
  ...BONUS_ROWS.flatMap((r) => r.fields.map((f) => f.name)),
  ...OPTIONAL_ROWS.flatMap((r) => r.fields.map((f) => f.name)),
  ...MERC_TABLES.flatMap((t) => t.fields.map((f) => f.name)),
])

// Kaynak sayfanın varsayılanları
export const DEFAULT_VALUES: Values = (() => {
  const v: Values = {
    g: 'g9', s: 's9', m: 'm9', c: 'c9',
    x1: 'on', x3: 'on', x5: 'on', x2: 'on',
    mm: 'i', e: 'other', om: 'on', of: 'on', oa: 'on', or: 'on',
    // Hedge varsayılanı kaynak sayfada 'full' olsa da bizde 'no' ile başlar
    rec: 'on', hedge: 'no', t: '',
    gst: '8', sst: '8', mst: '8', cst: '0',
    epics: '0', leadership: '0', authority: '0', dominance: '0',
  }
  for (const f of [...BONUS_ROWS, ...OPTIONAL_ROWS].flatMap((r) => r.fields)) v[f.name] = '0'
  for (const tbl of MERC_TABLES) for (const f of tbl.fields) v[f.name] = '0'
  return v
})()

function levelNum(v: string | undefined): number {
  const n = parseInt(String(v ?? '').replace(/[gsm]/, ''), 10)
  return Number.isNaN(n) ? 0 : n
}

export interface Visibility {
  rows: Record<string, boolean> // satır key'i → görünürlük (BONUS_ROWS / OPTIONAL_ROWS key'leri)
  tables: Record<string, boolean> // merc1..4 → görünürlük
  hidden: Set<string> // submit'te gönderilmeyecek alanlar
}

// Kaynak sayfanın update() script'inin portu
export function computeVisibility(v: Values): Visibility {
  const g = levelNum(v.g)
  const s = levelNum(v.s)
  const m = levelNum(v.m)
  const eq = v.x1 === 'on'
  const mb = v.x2 === 'on'
  const eqgsm = v.x3 === 'on'
  const eqgsmc = eqgsm && v.x5 === 'on'
  const hasGf = g > 8 || (g === 8 && v.lgf !== 'on')
  const hasSf = s > 5 || (s === 5 && v.lsf !== 'on')
  const hasGmf = g > 5 || (g === 5 && v.lgf !== 'on')
  const hasSmf = s > 8 || (s === 8 && v.lsf !== 'on')
  const showGExtra = g >= 2
  const showSExtra = s >= 5
  const hideSpecial = mb || (eq && eqgsm && m > 0)
  const showDom = m > 0
  const showLst = v.rec !== 'on'
  const showCat = Number(v.cs || 0) !== 0 || Number(v.ch || 0) !== 0 || eqgsmc
  const adv = v.x4 === 'on'

  const mmVis = m >= 4 && !(eqgsm && mb)
  const mrVis = m === 3 && !(eqgsm && mb)
  const smVis = !hideSpecial && hasSmf
  const gmVis = !hideSpecial && !hasSmf && hasGmf

  const rows: Record<string, boolean> = {
    mg: showGExtra,
    ms: showSExtra,
    'gm-main': true,
    'gm-dd': adv,
    ga: !eq,
    gr: !eq,
    sm2: !eqgsm,
    'sm2-dd': adv && !eqgsm,
    mm: mmVis,
    'mm-dd': adv && mmVis,
    mr: mrVis,
    'mr-dd': adv && mrVis,
    sf: !eq && !hasGf && m < 3 && hasSf,
    gf: !eq && hasGf,
    mf: !eq && !hasGf && m >= 3,
    gm: gmVis,
    'gm-dd2': adv && gmVis,
    sm: smVis,
    'sm-dd': adv && smVis,
    emh: true,
    c: !eqgsmc,
    'c-dd': adv && !eqgsmc,
    extra: true,
  }
  for (const k of ['cat5', 'cat6', 'cat7', 'cat9']) rows[k] = showCat

  // Kaynak: merc tabloları yalnızca mm='c' iken ve G seviyesine göre tek tablo gösterilir
  const tables: Record<string, boolean> = {}
  if (v.mm === 'c') {
    const tbl = MERC_TABLES.find((t) => g <= t.gMax) ?? MERC_TABLES[MERC_TABLES.length - 1]
    for (const t of MERC_TABLES) tables[t.key] = t.key === tbl.key
  } else {
    for (const t of MERC_TABLES) tables[t.key] = false
  }

  const hidden = new Set<string>()
  for (const r of [...BONUS_ROWS, ...OPTIONAL_ROWS]) {
    if (!rows[r.key]) for (const f of r.fields) hidden.add(f.name)
  }
  if (!rows.mg) for (const f of MISSING_G) hidden.add(f.name)
  if (!rows.ms) for (const f of MISSING_S) hidden.add(f.name)
  if (g < 5) hidden.add('lgf') // lgf yalnızca G5+ iken görünür
  if (!eqgsm) hidden.add('x5') // x5 yalnızca x3 işaretliyken görünür
  if (!showDom) {
    hidden.add('dominance')
    hidden.add('mst')
  }
  if (!showLst) {
    hidden.add('gst')
    hidden.add('sst')
  }
  if (!showCat) hidden.add('cst')
  for (const t of MERC_TABLES) {
    if (!tables[t.key]) for (const f of t.fields) hidden.add(f.name)
  }
  for (const c of CAT_ROWS) if (!rows[c.key]) hidden.add(c.name)

  return { rows, tables, hidden }
}

// Submit öncesi: kaynaktaki disable davranışının karşılığı —
// gizli alanlar ve 0/boş sayısal alanlar query'ye alınmaz.
export function sanitizeValues(v: Values): Values {
  const vis = computeVisibility(v)
  const out: Values = {}
  for (const [k, val] of Object.entries(v)) {
    if (vis.hidden.has(k)) continue
    if (val === '' || val === undefined) continue
    if (NUMERIC_FIELDS.has(k) && val === '0') continue
    out[k] = val
  }
  return out
}
