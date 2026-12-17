// ===========================================================================
// BRAND — Cloud Functions tarafı klan kimliği
// ---------------------------------------------------------------------------
// Başka bir klana kurarken bu dosyayı src/brand.ts ile AYNI değerlerle yapılandırın.
// Hassas olmayan alanlar env'den de gelebilir (Firebase Functions ortam değişkenleri).
// ===========================================================================
module.exports = {
  // Kısa ad — e-posta konu öneki (örn. "PAR — Yeni duyuru")
  name: 'PAR',
  siteUrl: process.env.SITE_URL || 'https://tbpar.web.app',
  adminEmail: process.env.ADMIN_EMAIL || 'bahadir.kacmaz@gmail.com',
  mailFrom: process.env.MAIL_FROM || 'PAR Klanı <tbparklan@gmail.com>',
  mailReplyTo: process.env.MAIL_REPLY_TO || 'tbparklan@gmail.com',
}
