// i18n_eps_tabs.mjs — Epic Stack "yerel / k122.net" ayrımının çeviri anahtarlarını ekler.
// calc.tabEps metnini günceller, calc.tabEpsLocal + eps.* anahtarlarını ekler. Tekrar çalıştırılabilir.
import { readFileSync, writeFileSync } from 'node:fs'

const EPS_KEYS = [
  'titleLocal',
  'localNote',
  'calcLocal',
  'calcRemote',
  'needCalib',
  'needLeadership',
  'gotoRemote',
  'gotoLocal',
  'readyL',
  'localReadyNow',
  'calibSaved',
  'remoteHint',
  'noLocalData',
  'pickReady',
]

const T = {
  tr: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Yerel Epic Stack',
    titleLocal: 'Yerel Epic Stack Hesaplayıcı',
    localNote:
      "Bu araç ağa gitmez; k122.net'ten daha önce alınmış grup bütçelerini cihazında kullanır. Yeni bir Leadership değeri için ⚔️ k122.net sekmesini kullan.",
    calcLocal: 'Yerel hesapla',
    calcRemote: "k122.net'ten hesapla",
    needCalib:
      'Bu yapılandırma ve Leadership için yerel kalibrasyon yok. Önce k122.net sekmesinden bir kez hesaplayın; sonra bu değer her zaman cihazında hesaplanır.',
    needLeadership: 'Önce Leadership değerini gir.',
    gotoRemote: 'k122.net sekmesine geç',
    gotoLocal: 'Yerel hesapla',
    readyL: 'Bu yapılandırma için hazır Leadership örneği: {{n}}',
    localReadyNow: 'girdiğin değer hazır',
    calibSaved: 'Kaydedildi; bu değer artık ⚡ Yerel Epic Stack sekmesinde ağ olmadan hesaplanır.',
    remoteHint: 'Sonuç k122.net vekilinden alındı.',
    noLocalData: 'Bu yapılandırma için yerleşik yerel veri yok.',
    pickReady: 'Hesaplamak için aşağıdan bir Leadership değeri seç',
  },
  en: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Local Epic Stack',
    titleLocal: 'Local Epic Stack Calculator',
    localNote:
      'This tool never goes online; it reuses group budgets previously fetched from k122.net on your device. For a new Leadership value use the ⚔️ k122.net tab.',
    calcLocal: 'Compute locally',
    calcRemote: 'Compute on k122.net',
    needCalib:
      'No local calibration for this configuration and Leadership. Compute it once in the k122.net tab; afterwards this value is always calculated on your device.',
    needLeadership: 'Enter a Leadership value first.',
    gotoRemote: 'Go to k122.net tab',
    gotoLocal: 'Compute locally',
    readyL: 'Leadership samples ready for this configuration: {{n}}',
    localReadyNow: 'your value is ready',
    calibSaved: 'Saved — this value can now be computed without network in the ⚡ Local Epic Stack tab.',
    remoteHint: 'Result fetched from the k122.net proxy.',
    noLocalData: 'No built-in local data for this configuration.',
    pickReady: 'Pick a Leadership value below to compute',
  },
  de: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Lokaler Epic Stack',
    titleLocal: 'Lokaler Epic-Stack-Rechner',
    localNote:
      'Dieses Tool geht nie online; es nutzt auf dem Gerät die zuvor von k122.net abgerufenen Gruppenbudgets. Für einen neuen Leadership-Wert den Reiter ⚔️ k122.net benutzen.',
    calcLocal: 'Lokal berechnen',
    calcRemote: 'Auf k122.net berechnen',
    needCalib:
      'Keine lokale Kalibrierung für diese Konfiguration und Leadership. Einmal im k122.net-Reiter berechnen; danach wird dieser Wert immer auf dem Gerät berechnet.',
    needLeadership: 'Zuerst einen Leadership-Wert eingeben.',
    gotoRemote: 'Zum k122.net-Reiter',
    gotoLocal: 'Lokal berechnen',
    readyL: 'Leadership-Beispiele für diese Konfiguration verfügbar: {{n}}',
    localReadyNow: 'dein Wert ist bereit',
    calibSaved: 'Gespeichert — dieser Wert ist im ⚡ lokalen Reiter jetzt ohne Netzwerk verfügbar.',
    remoteHint: 'Ergebnis vom k122.net-Proxy.',
    noLocalData: 'Keine eingebauten lokalen Daten für diese Konfiguration.',
    pickReady: 'Wähle unten einen Leadership-Wert zum Berechnen',
  },
  es: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Epic Stack local',
    titleLocal: 'Calculadora Epic Stack local',
    localNote:
      'Esta herramienta nunca se conecta a internet; reutiliza en tu dispositivo los presupuestos de grupo obtenidos antes de k122.net. Para un Leadership nuevo usa la pestaña ⚔️ k122.net.',
    calcLocal: 'Calcular en el dispositivo',
    calcRemote: 'Calcular en k122.net',
    needCalib:
      'No hay calibración local para esta configuración y Leadership. Calcula una vez en la pestaña k122.net; después este valor siempre se calcula en tu dispositivo.',
    needLeadership: 'Introduce primero un valor de Leadership.',
    gotoRemote: 'Ir a la pestaña k122.net',
    gotoLocal: 'Calcular en el dispositivo',
    readyL: 'Muestras de Leadership listas para esta configuración: {{n}}',
    localReadyNow: 'tu valor está listo',
    calibSaved: 'Guardado — este valor ya puede calcularse sin red en la pestaña ⚡ Epic Stack local.',
    remoteHint: 'Resultado obtenido del proxy de k122.net.',
    noLocalData: 'No hay datos locales integrados para esta configuración.',
    pickReady: 'Elige un valor de Leadership abajo para calcular',
  },
  fr: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Epic Stack local',
    titleLocal: 'Calculateur Epic Stack local',
    localNote:
      "Cet outil ne se connecte jamais à internet ; il réutilise sur votre appareil les budgets de groupe déjà récupérés sur k122.net. Pour une nouvelle valeur de Leadership, utilisez l'onglet ⚔️ k122.net.",
    calcLocal: 'Calculer en local',
    calcRemote: 'Calculer sur k122.net',
    needCalib:
      "Aucun calibrage local pour cette configuration et ce Leadership. Calculez-le une fois dans l'onglet k122.net ; ensuite cette valeur sera toujours calculée sur votre appareil.",
    needLeadership: 'Saisissez d’abord une valeur de Leadership.',
    gotoRemote: 'Onglet k122.net',
    gotoLocal: 'Calculer en local',
    readyL: 'Échantillons de Leadership prêts pour cette configuration : {{n}}',
    localReadyNow: 'votre valeur est prête',
    calibSaved:
      "Enregistré — cette valeur peut désormais être calculée hors ligne dans l'onglet ⚡ Epic Stack local.",
    remoteHint: 'Résultat obtenu via le proxy k122.net.',
    noLocalData: 'Aucune donnée locale intégrée pour cette configuration.',
    pickReady: 'Choisissez une valeur Leadership ci-dessous pour calculer',
  },
  it: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Epic Stack locale',
    titleLocal: 'Calcolatore Epic Stack locale',
    localNote:
      'Questo strumento non si connette mai a Internet; riutilizza sul dispositivo i budget di gruppo già ottenuti da k122.net. Per un nuovo valore di Leadership usa la scheda ⚔️ k122.net.',
    calcLocal: 'Calcola in locale',
    calcRemote: 'Calcola su k122.net',
    needCalib:
      'Nessuna calibrazione locale per questa configurazione e Leadership. Calcolalo una volta nella scheda k122.net; poi questo valore sarà sempre calcolato sul dispositivo.',
    needLeadership: 'Inserisci prima un valore di Leadership.',
    gotoRemote: 'Vai alla scheda k122.net',
    gotoLocal: 'Calcola in locale',
    readyL: 'Campioni di Leadership pronti per questa configurazione: {{n}}',
    localReadyNow: 'il tuo valore è pronto',
    calibSaved: 'Salvato — questo valore ora può essere calcolato senza rete nella scheda ⚡ Epic Stack locale.',
    remoteHint: 'Risultato ottenuto dal proxy k122.net.',
    noLocalData: 'Nessun dato locale integrato per questa configurazione.',
    pickReady: 'Scegli un valore Leadership qui sotto per calcolare',
  },
  pl: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Lokalny Epic Stack',
    titleLocal: 'Lokalny kalkulator Epic Stack',
    localNote:
      'To narzędzie nigdy nie łączy się z siecią; korzysta na urządzeniu z budżetów grup wcześniej pobranych z k122.net. Dla nowej wartości Leadership użyj zakładki ⚔️ k122.net.',
    calcLocal: 'Oblicz lokalnie',
    calcRemote: 'Oblicz na k122.net',
    needCalib:
      'Brak lokalnej kalibracji dla tej konfiguracji i Leadership. Oblicz raz w zakładce k122.net; potem ta wartość będzie zawsze liczona na urządzeniu.',
    needLeadership: 'Najpierw podaj wartość Leadership.',
    gotoRemote: 'Przejdź do zakładki k122.net',
    gotoLocal: 'Oblicz lokalnie',
    readyL: 'Gotowe próbki Leadership dla tej konfiguracji: {{n}}',
    localReadyNow: 'twoja wartość jest gotowa',
    calibSaved: 'Zapisano — tę wartość można teraz obliczyć bez sieci w zakładce ⚡ Lokalny Epic Stack.',
    remoteHint: 'Wynik pobrany z proxy k122.net.',
    noLocalData: 'Brak wbudowanych danych lokalnych dla tej konfiguracji.',
    pickReady: 'Wybierz poniżej wartość Leadership, aby obliczyć',
  },
  pt: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Epic Stack local',
    titleLocal: 'Calculadora Epic Stack local',
    localNote:
      'Esta ferramenta nunca acessa a internet; reutiliza no dispositivo os orçamentos de grupo já obtidos do k122.net. Para um novo Leadership, use a aba ⚔️ k122.net.',
    calcLocal: 'Calcular no dispositivo',
    calcRemote: 'Calcular no k122.net',
    needCalib:
      'Sem calibração local para esta configuração e Leadership. Calcule uma vez na aba k122.net; depois este valor será sempre calculado no seu dispositivo.',
    needLeadership: 'Introduza primeiro um valor de Leadership.',
    gotoRemote: 'Ir para a aba k122.net',
    gotoLocal: 'Calcular no dispositivo',
    readyL: 'Amostras de Leadership prontas para esta configuração: {{n}}',
    localReadyNow: 'o seu valor está pronto',
    calibSaved: 'Guardado — este valor já pode ser calculado sem rede na aba ⚡ Epic Stack local.',
    remoteHint: 'Resultado obtido pelo proxy k122.net.',
    noLocalData: 'Não há dados locais incorporados para esta configuração.',
    pickReady: 'Escolha um valor de Leadership abaixo para calcular',
  },
  ru: {
    tabEps: 'Epic Stack (k122.net)',
    tabEpsLocal: 'Локальный Epic Stack',
    titleLocal: 'Локальный калькулятор Epic Stack',
    localNote:
      'Этот инструмент не выходит в сеть; использует на устройстве бюджеты групп, ранее полученные с k122.net. Для нового значения Leadership используйте вкладку ⚔️ k122.net.',
    calcLocal: 'Считать локально',
    calcRemote: 'Считать на k122.net',
    needCalib:
      'Нет локальной калибровки для этой конфигурации и Leadership. Один раз рассчитайте во вкладке k122.net; после это значение всегда будет считаться на устройстве.',
    needLeadership: 'Сначала укажите значение Leadership.',
    gotoRemote: 'Перейти во вкладку k122.net',
    gotoLocal: 'Считать локально',
    readyL: 'Готовые примеры Leadership для этой конфигурации: {{n}}',
    localReadyNow: 'ваше значение готово',
    calibSaved: 'Сохранено — теперь это значение можно считать без сети во вкладке ⚡ Локальный Epic Stack.',
    remoteHint: 'Результат получен через прокси k122.net.',
    noLocalData: 'Встроенных локальных данных для этой конфигурации нет.',
    pickReady: 'Выберите значение Leadership ниже, чтобы рассчитать',
  },
}

let changed = 0
for (const [lng, d] of Object.entries(T)) {
  const p = 'src/i18n/' + lng + '.json'
  const raw = readFileSync(p, 'utf8')
  const eol = raw.includes('\r\n') ? '\r\n' : '\n'
  const lines = raw.split(/\r?\n/)

  // 1) eps.* anahtarlarını "eps": { satırının hemen sonrasına ekle
  const epsIdx = lines.findIndex((l) => /^\s*"eps": \{\s*$/.test(l))
  if (epsIdx < 0) throw new Error(lng + ': "eps" bloğu bulunamadı')
  const ind = (lines[epsIdx].match(/^\s*/) || [''])[0] + '  '
  const add = EPS_KEYS.filter((k) => !raw.includes('"' + k + '":')).map(
    (k) => ind + JSON.stringify(k) + ': ' + JSON.stringify(d[k]) + ',',
  )
  if (add.length) lines.splice(epsIdx + 1, 0, ...add)

  // 2) calc.tabEps metnini güncelle + calc.tabEpsLocal ekle
  const tabIdx = lines.findIndex((l) => /^\s*"tabEps":\s".*",?\s*$/.test(l))
  if (tabIdx < 0) throw new Error(lng + ': "tabEps" satırı bulunamadı')
  const tInd = (lines[tabIdx].match(/^\s*/) || [''])[0]
  const hadComma = /,\s*$/.test(lines[tabIdx])
  lines[tabIdx] = tInd + JSON.stringify('tabEps') + ': ' + JSON.stringify(d.tabEps) + ','
  if (!raw.includes('"tabEpsLocal":')) {
    lines.splice(
      tabIdx + 1,
      0,
      tInd + JSON.stringify('tabEpsLocal') + ': ' + JSON.stringify(d.tabEpsLocal) + (hadComma ? ',' : ''),
    )
  }

  const out = lines.join(eol)
  const parsed = JSON.parse(out)
  for (const k of EPS_KEYS) {
    if (typeof parsed.eps[k] !== 'string') throw new Error(lng + ': eps.' + k + ' yazılmadı')
  }
  if (parsed.calc.tabEpsLocal !== d.tabEpsLocal) throw new Error(lng + ': calc.tabEpsLocal yazılmadı')
  writeFileSync(p, out)
  changed += add.length + 1
  console.log(lng + ': ' + add.length + ' eps anahtarı + tabEps güncellendi/eklendi')
}
console.log('BİTTİ, toplam eklenen/güncellenen: ' + changed)


