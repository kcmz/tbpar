import { useEffect, useState, type ChangeEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../contexts/AuthContext'
import { useBrand } from '../contexts/BrandContext'
import type { Brand } from '../brand'

// Renk alanları: key → i18n label anahtarı (admin.brand.colors.*)
const COLOR_FIELDS: Array<{ key: keyof Brand['theme']; label: string }> = [
  { key: 'gold', label: 'gold' },
  { key: 'goldDark', label: 'goldDark' },
  { key: 'goldLight', label: 'goldLight' },
  { key: 'bg', label: 'bg' },
  { key: 'bgCard', label: 'bgCard' },
  { key: 'bgCardHover', label: 'bgCardHover' },
  { key: 'text', label: 'text' },
  { key: 'textDim', label: 'textDim' },
  { key: 'red', label: 'red' },
  { key: 'redBright', label: 'redBright' },
  { key: 'border', label: 'border' },
  { key: 'themeColor', label: 'themeColor' },
]

export default function BrandAdminCard() {
  const { t } = useTranslation()
  const { isAdmin } = useAuth()
  const { brand, saveBrand, uploadBrandImage } = useBrand()

  // Yerel form durumu — Firestore'dan gelen brand ile senkron tutulur
  // [name, full, kingdom] yanına e-posta alanları
  const [name, setName] = useState(brand.name)
  const [full, setFull] = useState(brand.full)
  const [kingdom, setKingdom] = useState(brand.kingdom)
  const [mailFrom, setMailFrom] = useState(brand.contact.mailFrom)
  const [mailReplyTo, setMailReplyTo] = useState(brand.contact.mailReplyTo)
  const [colors, setColors] = useState(brand.theme)
  const [logo, setLogo] = useState(brand.assets.logo)
  const [hero, setHero] = useState(brand.assets.hero)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  // Firestore'dan güncelleme geldiyse formu tazele
  useEffect(() => {
    setName(brand.name)
    setFull(brand.full)
    setKingdom(brand.kingdom)
    setMailFrom(brand.contact.mailFrom)
    setMailReplyTo(brand.contact.mailReplyTo)
    setColors(brand.theme)
    setLogo(brand.assets.logo)
    setHero(brand.assets.hero)
  }, [brand])

  // Yalnızca sabit admin marka ayarlarını görebilir/değiştirebilir
  if (!isAdmin) return null

  function setColor(key: keyof Brand['theme'], value: string) {
    setColors((c) => ({ ...c, [key]: value }))
  }

  async function onUpload(kind: 'logo' | 'hero', e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true)
    setMsg('')
    try {
      const url = await uploadBrandImage(kind, file)
      if (kind === 'logo') setLogo(url)
      else setHero(url)
    } catch {
      setMsg(t('admin.brand.uploadError'))
    } finally {
      setBusy(false)
    }
  }

  async function onSave() {
    setBusy(true)
    setMsg('')
    try {
      await saveBrand({
        name,
        full,
        kingdom,
        theme: colors,
        assets: { logo, hero },
        // adminEmail/siteUrl gibi diğer iletişim alanları korunur (Firestore merge sığ olduğu için)
        contact: { ...brand.contact, mailFrom, mailReplyTo },
      })
      setMsg(t('admin.brand.saved'))
    } catch {
      setMsg(t('admin.brand.saveError'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="section">
      <h2>{t('admin.brand.title')}</h2>
      <p className="profile-hint">{t('admin.brand.hint')}</p>

      <div className="brand-admin-grid">
        <label>
          {t('admin.brand.name')}
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t('admin.brand.full')}
          <input value={full} onChange={(e) => setFull(e.target.value)} />
        </label>
        <label>
          {t('admin.brand.kingdom')}
          <input value={kingdom} onChange={(e) => setKingdom(e.target.value)} />
        </label>
      </div>

      <h3>{t('admin.brand.mailTitle')}</h3>
      <p className="profile-hint">{t('admin.brand.mailHint')}</p>
      <div className="brand-admin-grid">
        <label>
          {t('admin.brand.mailFrom')}
          <input
            value={mailFrom}
            onChange={(e) => setMailFrom(e.target.value)}
            placeholder="PAR Klanı <mail@gmail.com>"
          />
        </label>
        <label>
          {t('admin.brand.mailReplyTo')}
          <input
            value={mailReplyTo}
            onChange={(e) => setMailReplyTo(e.target.value)}
            placeholder="mail@gmail.com"
          />
        </label>
      </div>

      <h3>{t('admin.brand.colorsTitle')}</h3>
      <div className="brand-color-grid">
        {COLOR_FIELDS.map((f) => (
          <label key={f.key} className="brand-color">
            <input
              type="color"
              value={colors[f.key]}
              onChange={(e) => setColor(f.key, e.target.value)}
            />
            <span>{t(`admin.brand.colors.${f.label}`)}</span>
          </label>
        ))}
      </div>

      <h3>{t('admin.brand.imagesTitle')}</h3>
      <div className="brand-admin-grid">
        <div className="brand-img-field">
          <img src={logo} alt={t('admin.brand.logo')} className="brand-admin-preview" />
          <label className="btn btn-small btn-ghost brand-upload">
            {t('admin.brand.uploadLogo')}
            <input type="file" accept="image/*" onChange={(e) => onUpload('logo', e)} hidden />
          </label>
        </div>
        <div className="brand-img-field">
          <img src={hero} alt={t('admin.brand.hero')} className="brand-admin-preview" />
          <label className="btn btn-small btn-ghost brand-upload">
            {t('admin.brand.uploadHero')}
            <input type="file" accept="image/*" onChange={(e) => onUpload('hero', e)} hidden />
          </label>
        </div>
      </div>

      <div className="brand-admin-actions">
        <button className="btn btn-gold" onClick={onSave} disabled={busy}>
          {busy ? '…' : t('admin.brand.save')}
        </button>
        {msg && <span className="success-msg">{msg}</span>}
      </div>
    </section>
  )
}