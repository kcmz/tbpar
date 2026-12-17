import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage'
import { collection, addDoc, deleteDoc, doc } from 'firebase/firestore'
import { db, storage } from './firebase'

/**
 * Photo görselini istemci tarafında sıkıştırır (alan verimliliği).
 * Genişlik/yükseklik en fazla 1280px, JPEG kalite 0.72.
 * Zaten küçük olan dosyalar dokunulmadan döner.
 */
export async function compressPhotoImage(file: File): Promise<Blob> {
  const MAX_DIM = 1280
  const QUALITY = 0.72
  // Küçük dosyalar zaten uygunsa dokunma (PNG hariç — çoğu SS büyük PNG)
  if (file.size < 200 * 1024 && file.type !== 'image/png') return file

  const img = await loadPhoto(file)
  const scale = Math.min(1, MAX_DIM / img.width, MAX_DIM / img.height)
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return file
  ctx.drawImage(img, 0, 0, w, h)
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', QUALITY))
  return blob ?? file
}

function loadPhoto(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Görsel yüklenemedi'))
    }
    img.src = url
  })
}

/**
 * Bir etkinlik için kullanıcının foto görselini yükler ve
 * Firestore'a upload kaydı ekler. Dönen değer upload doc id'sidir.
 */
export async function uploadPhoto(
  eventId: string,
  uid: string,
  userName: string,
  file: File,
  storageDays: number,
): Promise<string> {
  const compressed = await compressPhotoImage(file)
  const path = `photos/${eventId}/${uid}/${Date.now()}.jpg`
  const storageRef = ref(storage, path)
  await uploadBytes(storageRef, compressed, { contentType: 'image/jpeg' })
  const downloadUrl = await getDownloadURL(storageRef)
  const uploadedAt = Date.now()
  const expiresAt = uploadedAt + Math.max(1, Number(storageDays) || 30) * 24 * 60 * 60 * 1000
  const docRef = await addDoc(collection(db, 'photoUploads'), {
    eventId,
    uid,
    userName,
    storagePath: path,
    downloadUrl,
    uploadedAt,
    expiresAt,
    sizeBytes: compressed.size,
  })
  return docRef.id
}

/** Bir fotoğrafı (Storage dosyası + Firestore kaydı) tamamen siler */
export async function deletePhoto(uploadId: string, storagePath: string): Promise<void> {
  try {
    await deleteObject(ref(storage, storagePath))
  } catch {
    /* dosya zaten silinmiş olabilir */
  }
  await deleteDoc(doc(db, 'photoUploads', uploadId))
}
