// Hesaplama aracı rehberi — hangi alana hangi ekrandan bilgi geleceğini gösterir.
// Görseller totalcalculator.org eğitim sayfasından (epic-tutorial.php) alınıp
// public/epic-tutorial/ altına kopyalanmıştır. chips = oyun terimleri (çevrilmez).

export type GuideKey = 'bonuses' | 'general' | 'result'

export interface GuideItem {
  img: string // yerel kopya (cache-bust sorgusu ile)
  remote: string // kaynak adres — yerel yüklenmezse otomatik kullanılır
  titleKey: string
  textKey: string
  chips: string[]
}

export interface GuideSection {
  titleKey: string
  items: GuideItem[]
}

// Görselleri yerel tutuyoruz; her biri için kaynak (totalcalculator.org) adresi
// de tanımlıdır — yerel dosya yüklenemezse panel kaynaktan gösterir.
const local = (file: string) => `/epic-tutorial/${file}?v=2`
const remote = (file: string) => `https://totalcalculator.org/img/epic-tutorial/${file}`

export const GUIDE: Record<GuideKey, GuideSection> = {
  bonuses: {
    titleKey: 'calc.bonuses',
    items: [
      {
        img: local('bonus-card.jpg'),
        remote: remote('bonus-card.jpg'),
        titleKey: 'calc.guide.items.bonusCard.title',
        textKey: 'calc.guide.items.bonusCard.text',
        chips: [
          'Strength → G Melee S',
          'Health → G Melee H',
          '…against epic monsters → Epics',
        ],
      },
      {
        img: local('report.jpg'),
        remote: remote('report.jpg'),
        titleKey: 'calc.guide.items.report.title',
        textKey: 'calc.guide.items.report.text',
        chips: ['S / H bonuses'],
      },
      {
        img: local('bonuses.png'),
        remote: remote('bonuses.png'),
        titleKey: 'calc.guide.items.bonusFilled.title',
        textKey: 'calc.guide.items.bonusFilled.text',
        chips: ['G / S / M', 'Vulture', 'Corax', 'Griffin', 'Royal Lion'],
      },
      {
        img: local('dragon.jpg'),
        remote: remote('dragon.jpg'),
        titleKey: 'calc.guide.items.dragon.title',
        textKey: 'calc.guide.items.dragon.text',
        chips: ['Army strength → Extra army S', 'Army health → Extra army H'],
      },
      {
        img: local('extra-bonuses.png'),
        remote: remote('extra-bonuses.png'),
        titleKey: 'calc.guide.items.extraFilled.title',
        textKey: 'calc.guide.items.extraFilled.text',
        chips: ['Extra army S', 'Extra army H'],
      },
    ],
  },
  general: {
    titleKey: 'calc.general',
    items: [
      {
        img: local('selection.jpg'),
        remote: remote('selection.jpg'),
        titleKey: 'calc.guide.items.selection.title',
        textKey: 'calc.guide.items.selection.text',
        chips: ['Leadership', 'Authority', 'Dominance', 'Weight'],
      },
      {
        img: local('bonus-card.jpg'),
        remote: remote('bonus-card.jpg'),
        titleKey: 'calc.guide.items.bonusCard.title',
        textKey: 'calc.guide.items.bonusCardVerify.text',
        chips: ['Strength', 'Health'],
      },
      {
        img: local('dragon.jpg'),
        remote: remote('dragon.jpg'),
        titleKey: 'calc.guide.items.dragon.title',
        textKey: 'calc.guide.items.dragon.dragonGeneral.text',
        chips: ['Leadership', 'Authority', 'Dominance'],
      },
      {
        img: local('general.png'),
        remote: remote('general.png'),
        titleKey: 'calc.guide.items.generalFilled.title',
        textKey: 'calc.guide.items.generalFilled.text',
        chips: ['G / S stacks', 'M stacks', 'Recommended G/S', 'Epic target'],
      },
      {
        img: local('output.png'),
        remote: remote('output.png'),
        titleKey: 'calc.guide.items.output.title',
        textKey: 'calc.guide.items.output.outputGeneral.text',
        chips: ['Weight', 'Leadership / Authority / Dominance'],
      },
    ],
  },
  result: {
    titleKey: 'calc.result',
    items: [
      {
        img: local('output.png'),
        remote: remote('output.png'),
        titleKey: 'calc.guide.items.output.title',
        textKey: 'calc.guide.items.output.text',
        chips: ['Weight', 'Total damage', 'Gold to revive', 'Troop counts'],
      },
      {
        img: local('additional.png'),
        remote: remote('additional.png'),
        titleKey: 'calc.guide.items.additional.title',
        textKey: 'calc.guide.items.additional.text',
        chips: ['Mercenary limits'],
      },
    ],
  },
}
