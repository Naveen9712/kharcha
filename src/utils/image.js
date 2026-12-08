/**
 * Prepare a photo for upload: decode it, shrink the longest side to `maxSide`,
 * and re-encode as JPEG. Re-encoding also drops EXIF metadata (GPS location,
 * camera details), so nothing personal hidden in the file is sent.
 */
export const MAX_FEEDBACK_PHOTOS = 3
const MAX_BYTES = 5 * 1024 * 1024

async function decode(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      /* fall back to <img> below (older Safari) */
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

export async function preparePhoto(file, { maxSide = 1600, quality = 0.82 } = {}) {
  if (!file || !/^image\//.test(file.type || 'image/')) throw new Error(`“${file?.name || 'File'}” is not a photo.`)
  let source
  try {
    source = await decode(file)
  } catch {
    throw new Error(`“${file.name}” couldn't be opened. Please choose a JPG or PNG photo or a screenshot.`)
  }
  const w = source.width || source.naturalWidth
  const h = source.height || source.naturalHeight
  const scale = Math.min(1, maxSide / Math.max(w, h))
  const width = Math.max(1, Math.round(w * scale))
  const height = Math.max(1, Math.round(h * scale))
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff' // transparent PNG screenshots get a white background in JPEG
  ctx.fillRect(0, 0, width, height)
  ctx.drawImage(source, 0, 0, width, height)
  source.close?.()
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  if (!blob) throw new Error(`“${file.name}” couldn't be processed.`)
  if (blob.size > MAX_BYTES) throw new Error(`“${file.name}” is too large even after resizing.`)
  const dataUrl = await new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(new Error('Could not read the photo.'))
    r.readAsDataURL(blob)
  })
  return { name: file.name, dataUrl, width, height, size: blob.size }
}

export const formatBytes = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
