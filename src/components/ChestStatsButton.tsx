import { useTranslation } from 'react-i18next'
import { openChestStats } from './ChestStatsModal'

/** chesttracker.com paylaşım linki mi? */
export function isChestTrackerUrl(url: string): boolean {
  return /chesttracker\.com\/counts\/[A-Za-z0-9]+/i.test(url.trim())
}

/**
 * "Sandık Verilerim" butonu (Hızlı Erişim kartlarında).
 * Tıklanınca kullanıcının kendi sandık verilerini gösteren pencereyi açar;
 * veriler ChestTracker'ın genel JSON API'sinden okunur.
 */
export default function ChestStatsButton(_props: { url?: string }) {
  const { t } = useTranslation()

  return (
    <button className="btn btn-gold btn-small chest-stats-btn" onClick={openChestStats} title={t('chestStats.hint')}>
      🏆 {t('chestStats.myStats')}
    </button>
  )
}

ChestStatsButton.isChestTrackerUrl = isChestTrackerUrl
