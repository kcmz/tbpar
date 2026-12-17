export type Role = 'admin' | 'lider' | 'kidemli' | 'uye'
export type Status = 'pending' | 'active' | 'blocked'

// Site yöneticisi — bu e-posta her zaman tam yetkilidir (sunucu kurallarında da sabittir)
export const ADMIN_EMAIL = 'bahadir.kacmaz@gmail.com'

export function isAdminEmail(email?: string | null): boolean {
  return !!email && email.toLowerCase() === ADMIN_EMAIL
}

export interface UserProfile {
  uid: string
  email: string
  displayName: string
  role: Role
  status: Status
  createdAt: number
  language?: string // kullanıcının tercih ettiği arayüz dili
  chatSeenAt?: number // sohbeti en son gördüğü zaman (bahsetme bildirimleri için)
  announcementsSeenAt?: number // duyuruları en son gördüğü zaman (rozet için)
  needsName?: boolean // Google ile gelip henüz oyuncu adı belirlememiş kullanıcı
  // E-posta bildirim tercihleri (Profil → 📧 E-posta Bildirimleri)
  emailNotify?: {
    enabled?: boolean // ana şalter (varsayılan: kapalı)
    announcements?: boolean // yeni duyurular
    mentions?: boolean // @ ile bahsedilme
    replies?: boolean // mesaj yanıtları
    to?: string // boşsa hesap e-postası kullanılır
  }
}

export interface Announcement {
  id: string
  title: string
  body: string
  category: 'general' | 'event' | 'war' | 'important'
  pinned: boolean
  createdAt: number
  createdBy: string
  authorName: string
}

export interface QuickLink {
  id: string
  title: string
  url: string
  description: string
  createdAt: number
  createdBy: string
  order?: number // yönetimde belirlenen sıralama (yoksa createdAt sırası)
}

export interface ChatMessage {
  id: string
  text: string
  authorUid: string
  authorName: string
  createdAt: number
  mentions?: string[] // @ ile bahsedilen kullanıcıların uid'leri
  replyTo?: {
    id: string
    authorName: string
    text: string
  } // yanıtlanan mesaj (önizleme)
  reactions?: Record<string, string[]> // emoji → tepki koyan uid'ler (WhatsApp gibi)
}

// Kanıt etkinliği (kıdemli/lider/admin oluşturur, üyeler SS kanıtı yükler)
export interface ProofEvent {
  id: string
  title: string
  description?: string
  createdAt: number
  createdBy: string // uid
  authorName: string
  storageDays: number // fotoğraflar kaç gün saklanacak
  status: 'open' | 'closed'
}

// Kanıt yüklemesi (bir etkinlik için bir üyenin SS kanıtı)
export interface ProofUpload {
  id: string
  eventId: string
  uid: string // yükleyen
  userName: string
  storagePath: string // Firebase Storage yolu
  downloadUrl: string
  uploadedAt: number
  expiresAt: number // otomatik silme zamanı
  sizeBytes: number
}

