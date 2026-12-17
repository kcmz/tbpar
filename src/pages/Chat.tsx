import { memo, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  addDoc,
  deleteDoc,
  updateDoc,
  doc,
  getDocs,
  arrayRemove,
  arrayUnion,
} from 'firebase/firestore'
import { db } from '../lib/firebase'
import { useAuth } from '../contexts/AuthContext'
import { translateText } from '../lib/translate'
import type { ChatMessage, UserProfile } from '../types'

const MESSAGES_SHOWN = 100 // ekranda gösterilen mesaj sayısı (Cloud Function 500 saklar)

export default function Chat() {
  const { t, i18n } = useTranslation()
  const { profile, isManager } = useAuth()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [translations, setTranslations] = useState<Record<string, string>>({})
  const [translatedIds, setTranslatedIds] = useState<Set<string>>(new Set())
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(new Set())
  const [trError, setTrError] = useState('')
  const [members, setMembers] = useState<UserProfile[]>([])
  const [mentionUids, setMentionUids] = useState<string[]>([])
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null)
  const bottomRef = useRef<HTMLDivElement>(null)
  const boxRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // Kullanıcı en alttayken otomatik kaydır; yukarı okurken rahatsız etme
  const stickToBottomRef = useRef(true)
  const seenAtRef = useRef(0)
  const firstLoadRef = useRef(true)

  // @ ile bahsedilebilecek aktif üyeler (bir kez yüklenir; canlı dinleyici gereksiz)
  useEffect(() => {
    let cancelled = false
    const q = query(collection(db, 'users'), where('status', '==', 'active'))
    getDocs(q)
      .then((snap) => {
        if (cancelled) return
        setMembers(snap.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<UserProfile, 'uid'>) })))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Yazılan metnin sonundaki "@kısım" ile eşleşen üyeler
  const mentionQuery = useMemo(() => {
    const m = text.match(/@([^@\s]*)$/)
    return m ? m[1] : null
  }, [text])

  const suggestions = useMemo(() => {
    if (mentionQuery === null || !profile) return []
    const q = mentionQuery.toLowerCase()
    return members
      .filter((m) => m.uid !== profile.uid)
      .filter((m) => (m.displayName ?? '').toLowerCase().includes(q))
      .slice(0, 6)
  }, [mentionQuery, members, profile])

  function pickMember(m: UserProfile) {
    setText((prev) => prev.replace(/@([^@\s]*)$/, `@${m.displayName} `))
    setMentionUids((prev) => (prev.includes(m.uid) ? prev : [...prev, m.uid]))
    inputRef.current?.focus()
  }

  // Son 100 mesaj: EN YENİ 100 çekilir (asc+limit en eskileri veriyordu — hata düzeltildi)
  useEffect(() => {
    const q = query(collection(db, 'messages'), orderBy('createdAt', 'desc'), limit(MESSAGES_SHOWN))
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
      list.reverse() // ekranda eskiden yeniye
      setMessages(list)
    })
  }, [])

  // Kullanıcı en altta mı? (scroll takibi)
  function onScroll() {
    const el = boxRef.current
    if (!el) return
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120
  }

  // Kutunun İÇİNİ en alta kaydır (sayfayı değil — scrollIntoView tüm sayfayı kaydırıyordu)
  function scrollChatBottom(behavior: ScrollBehavior = 'auto') {
    const el = boxRef.current
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior })
  }

  // Yeni mesajda yalnızca kullanıcı en alttayken otomatik kaydır
  useEffect(() => {
    if (messages.length === 0) return // boşken firstLoadRef'i harcama — ilk gerçek mesajda kullan
    const el = boxRef.current
    if (!el) return

    if (firstLoadRef.current) {
      // İlk yükleme: font/medya yerleşimi gecikebilir — içerik yerleşene kadar
      // birkaç kez (100ms aralıkla) en alta sabitle, sonra normal moda geç.
      let tries = 0
      scrollChatBottom()
      const timer = window.setInterval(() => {
        tries += 1
        const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 4
        if (atBottom || tries >= 15) {
          window.clearInterval(timer)
          firstLoadRef.current = false
          return
        }
        scrollChatBottom() // yerleşim değiştiyse tekrar en alta
      }, 100)
      return () => window.clearInterval(timer)
    }

    if (stickToBottomRef.current) scrollChatBottom('smooth')
  }, [messages])

  // Sohbeti "görüldü" işaretle — 30 sn'de bir ve sekme görünürken (gereksiz yazmayı önler)
  useEffect(() => {
    if (!profile) return
    const now = Date.now()
    if (now - seenAtRef.current < 30000) return
    if (document.visibilityState !== 'visible') return
    seenAtRef.current = now
    updateDoc(doc(db, 'users', profile.uid), { chatSeenAt: now }).catch(() => {})
  }, [messages, profile])

  // Kararlı geri çağırmalar — satırların gereksiz yeniden render'ını önler (yazarken kayma/kasma fix)
  const handleToggleTranslate = useCallback(
    (id: string) => {
      setTrError('')
      if (translatedIds.has(id)) {
        setTranslatedIds((prev) => {
          const s = new Set(prev)
          s.delete(id)
          return s
        })
        return
      }
      const msg = messages.find((m) => m.id === id)
      if (!msg) return
      setTranslatingIds((prev) => new Set(prev).add(id))
      const target = i18n.language.slice(0, 2)
      translateText(msg.text, target)
        .then((tr) => {
          setTranslations((prev) => ({ ...prev, [id]: tr }))
          setTranslatedIds((prev) => new Set(prev).add(id))
        })
        .catch(() => setTrError(t('chat.translateError')))
        .finally(() => {
          setTranslatingIds((prev) => {
            const s = new Set(prev)
            s.delete(id)
            return s
          })
        })
    },
    [translatedIds, messages, i18n.language, t],
  )

  const handleDelete = useCallback(
    (id: string) => {
      if (!confirm(t('chat.confirmDelete'))) return
      void deleteDoc(doc(db, 'messages', id))
    },
    [t],
  )

  const startReply = useCallback((m: ChatMessage) => {
    setReplyingTo(m)
    inputRef.current?.focus()
  }, [])

  // Mesaja emoji tepkisi ekle/kaldır (WhatsApp gibi)
  const handleReact = useCallback(
    (id: string, emoji: string) => {
      if (!profile) return
      const msg = messages.find((m) => m.id === id)
      const has = (msg?.reactions?.[emoji] ?? []).includes(profile.uid)
      updateDoc(doc(db, 'messages', id), {
        [`reactions.${emoji}`]: has ? arrayRemove(profile.uid) : arrayUnion(profile.uid),
      }).catch(() => {})
    },
    [profile, messages],
  )

  // @ butonu: imlecin kaldığı yere @ ekler — bahsetme listesi açılır
  function insertMention() {
    const el = inputRef.current
    if (!el) return
    el.focus()
    const pos = el.selectionStart ?? text.length
    const next = `${text.slice(0, pos)}@${text.slice(pos)}`
    setText(next)
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = pos + 1
    })
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault()
    const msg = text.trim()
    if (!msg || !profile || sending) return
    setSending(true)
    try {
      await addDoc(collection(db, 'messages'), {
        text: msg,
        authorUid: profile.uid,
        authorName: profile.displayName,
        createdAt: Date.now(),
        mentions: mentionUids,
        ...(replyingTo
          ? {
              replyTo: {
                id: replyingTo.id,
                authorName: replyingTo.authorName,
                text: replyingTo.text.slice(0, REPLY_PREVIEW),
              },
            }
          : {}),
      })
      setText('')
      setMentionUids([])
      setReplyingTo(null)
      stickToBottomRef.current = true
      inputRef.current?.focus()
    } catch {
      setTrError(t('common.error'))
    } finally {
      setSending(false)
    }
  }

  // Üye: yalnızca kendi mesajını ve son 1 dakika içindeyse silebilir.
  // Lider/Kıdemli/Admin: moderasyon amaçlı her mesajı silebilir.
  const canDeleteMsg = useCallback(
    (m: ChatMessage): boolean => {
      if (isManager) return true
      if (m.authorUid !== profile?.uid) return false
      return Date.now() - (m.createdAt || 0) < 60 * 1000
    },
    [isManager, profile?.uid],
  )

  return (
    <div className="page chat-page">
      <div className="section-head">
        <h1>💬 {t('chat.title')}</h1>
        <span className="chat-limit">{t('chat.limit')}</span>
      </div>

      <div className="chat-box" ref={boxRef} onScroll={onScroll}>
        {messages.length === 0 ? (
          <p className="empty-msg">{t('chat.empty')}</p>
        ) : (
          messages.map((m) => (
            <MessageRow
              key={m.id}
              m={m}
              mine={m.authorUid === profile?.uid}
              canDelete={canDeleteMsg(m)}
              members={members}
              translated={translatedIds.has(m.id)}
              translating={translatingIds.has(m.id)}
              translation={translations[m.id]}
              uid={profile?.uid ?? ''}
              onTranslate={handleToggleTranslate}
              onDelete={handleDelete}
              onReply={startReply}
              onReact={handleReact}
            />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {trError && <p className="error-msg">{trError}</p>}

      <form className="chat-input" onSubmit={handleSend}>
        <div className="chat-input-wrap">
          {replyingTo && (
            <div className="reply-bar">
              <span className="reply-bar-text">
                ↩ <b>{replyingTo.authorName}</b>: {replyingTo.text.slice(0, 60)}
                {replyingTo.text.length > 60 ? '…' : ''}
              </span>
              <button type="button" className="icon-btn" onClick={() => setReplyingTo(null)} aria-label={t('common.close')}>
                ✕
              </button>
            </div>
          )}
          {suggestions.length > 0 && (
            <div className="mention-list">
              <span className="mention-hint">{t('chat.mentionHint')}</span>
              {suggestions.map((m) => (
                <button type="button" key={m.uid} onClick={() => pickMember(m)}>
                  <span className={`badge role-${m.role}`}>{t(`roles.${m.role}`)}</span>
                  {m.displayName}
                </button>
              ))}
            </div>
          )}
          <div className="chat-input-row">
            <button
              type="button"
              className="mention-btn"
              title={t('chat.mentionBtn')}
              onClick={insertMention}
            >
              @
            </button>
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={replyingTo ? t('chat.replyPlaceholder', { name: replyingTo.authorName }) : t('chat.placeholder')}
              maxLength={1000}
            />
          </div>
        </div>
        <button className="btn btn-gold" disabled={sending || !text.trim()}>
          ➤ {t('chat.send')}
        </button>
      </form>
    </div>
  )
}

const REPLY_PREVIEW = 100

// Mesaja eklenebilen tepki emojileri (WhatsApp gibi)
const REACTIONS = ['👍', '👌', '👎', '😮', '😢', '❤️', '😂', '🤣']

// Tek mesaj satırı — memo sayesinde yazarken yukarıdaki 100 mesaj yeniden render edilmez
const MessageRow = memo(function MessageRow({
  m,
  mine,
  canDelete,
  members,
  translated,
  translating,
  translation,
  uid,
  onTranslate,
  onDelete,
  onReply,
  onReact,
}: {
  m: ChatMessage
  mine: boolean
  canDelete: boolean
  members: UserProfile[]
  translated: boolean
  translating: boolean
  translation?: string
  uid: string
  onTranslate: (id: string) => void
  onDelete: (id: string) => void
  onReply: (m: ChatMessage) => void
  onReact: (id: string, emoji: string) => void
}) {
  const { t } = useTranslation()
  const [picker, setPicker] = useState(false)
  // Yazarın rolü (Lider/Kıdemli ise adın yanında parantezle gösterilir)
  const authorRole = members.find((x) => x.uid === m.authorUid)?.role
  const showRole = authorRole === 'lider' || authorRole === 'kidemli'
  // emoji → uid listesi (boş olmayanlar)
  const reactions = Object.entries(m.reactions ?? {}).filter(([, uids]) => uids.length > 0)
  function who(uids: string[]) {
    return uids
      .map((u) => (u === uid ? t('chat.you') : members.find((x) => x.uid === u)?.displayName ?? '—'))
      .join(', ')
  }
  return (
    <div className={`msg ${mine ? 'mine' : 'other'}`}>
      <div className="msg-head">
        <span className="msg-author">
          {m.authorName}
          {showRole && <span className={`msg-role role-${authorRole}`}> ({t(`roles.${authorRole}`)})</span>}
        </span>
        <span>
          {new Date(m.createdAt).toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </span>
      </div>
      <div className="msg-row">
        <div className="msg-bubble">
          {m.replyTo && (
            <div className="msg-quote">
              <b>↩ {m.replyTo.authorName}</b>
              <span>{m.replyTo.text}</span>
            </div>
          )}
          {translated ? (
            <>
              <span className="msg-trans">{translation}</span>
              <button className="icon-btn msg-orig" onClick={() => onTranslate(m.id)}>
                {t('chat.showOriginal')}
              </button>
            </>
          ) : (
            renderMentions(m.text, members)
          )}
          {reactions.length > 0 && (
            <div className="react-badges">
              {reactions.map(([emoji, uids]) => (
                <button
                  key={emoji}
                  type="button"
                  className={`react-badge${uids.includes(uid) ? ' mine' : ''}`}
                  title={`${t(`chat.reactions.${emoji}`)}: ${who(uids)}`}
                  onClick={() => onReact(m.id, emoji)}
                >
                  <span>{emoji}</span>
                  <b>{uids.length}</b>
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          className="tr-btn"
          title={t('chat.translate')}
          onClick={() => onTranslate(m.id)}
          disabled={translating}
        >
          {translating ? '⏳' : '🌐'}
        </button>
      </div>
      {/* Aksiyonlar: mesajın sağ altında (tepki ekleme +, reply, sil) — rozetler bubble içinde solda kalır */}
      <div className="msg-foot">
        <span className="msg-actions">
          <button className="icon-btn react-add" title={t('chat.react')} onClick={() => setPicker((p) => !p)}>
            <svg className="plus-ico" viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          {picker && (
            <span className="react-picker">
              {REACTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  title={t(`chat.reactions.${e}`)}
                  onClick={() => {
                    onReact(m.id, e)
                    setPicker(false)
                  }}
                >
                  {e}
                </button>
              ))}
            </span>
          )}
          <button className="icon-btn" title={t('chat.reply')} onClick={() => onReply(m)}>
            ↩
          </button>
          {canDelete && (
            <button className="icon-btn" title={t('chat.delete')} onClick={() => onDelete(m.id)}>
              🗑️
            </button>
          )}
        </span>
      </div>
    </div>
  )
})

// @bahsetmeleri vurgula
function renderMentions(text: string, members: UserProfile[]) {
  const parts = text.split(/(@[^\s@]+)/g)
  return parts.map((part, i) => {
    if (part.startsWith('@')) {
      const name = part.slice(1)
      const hit = members.some((m) => (m.displayName ?? '').toLowerCase() === name.toLowerCase())
      if (hit) {
        return (
          <span key={i} className="mention">
            {part}
          </span>
        )
      }
    }
    return <span key={i}>{part}</span>
  })
}
