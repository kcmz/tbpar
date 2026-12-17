// Ücretsiz Google Translate uç noktası ile metin çevirisi (sonuçlar önbelleğe alınır)
const cache = new Map<string, string>()

export async function translateText(text: string, target: string): Promise<string> {
  const key = `${target}:${text}`
  const hit = cache.get(key)
  if (hit) return hit

  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
    target,
  )}&dt=t&q=${encodeURIComponent(text)}`
  const res = await fetch(url)
  if (!res.ok) throw new Error('translate failed')
  const data = await res.json()
  const translated = ((data[0] as Array<[string, unknown]>) ?? [])
    .map((seg) => seg[0])
    .join('')
  cache.set(key, translated)
  return translated
}
