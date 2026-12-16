// 照片与菜单分开存，避免占用 localStorage 里留给记录和菜单的空间。
const pictures = new Map()
let db
export function openPhotos() {
  return new Promise((finish) => {
    const timer = setTimeout(() => finish(false), 1500)
    const resolve = (ready) => {
      clearTimeout(timer)
      finish(ready)
    }
    const request = indexedDB.open('eat-what-photos', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('shots')
    request.onerror = request.onblocked = () => resolve(false)
    request.onsuccess = () => {
      db = request.result
      db.onversionchange = () => db.close()
      const cursor = db.transaction('shots').objectStore('shots').openCursor()
      cursor.onerror = () => resolve(false)
      cursor.onsuccess = () => {
        const row = cursor.result
        if (!row) return resolve(true)
        const { name, blob } = row.value || {}
        if (blob instanceof Blob && blob.type === 'image/jpeg')
          pictures.set(row.key, { name, url: URL.createObjectURL(blob) })
        row.continue()
      }
    }
  }).catch(() => false)
}

export function shot(d) {
  const item = pictures.get(d.id)
  return item && item.name === d.name ? item.url : null
}

export function storeShots(changes) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('shots', 'readwrite')
    const store = tx.objectStore('shots')
    for (const { id, name, blob } of changes) {
      if (blob) store.put({ name, blob }, id)
      else store.delete(id)
    }
    tx.onabort = () => reject(tx.error)
    tx.oncomplete = () => {
      for (const { id, name, blob } of changes) {
        const previous = pictures.get(id)
        if (previous) URL.revokeObjectURL(previous.url)
        pictures.delete(id)
        if (blob) pictures.set(id, { name, url: URL.createObjectURL(blob) })
      }
      resolve()
    }
  })
}

// 用解码后的像素重新编码，不复制原文件名、定位等 EXIF 信息。
async function compress(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || file.size > 20 * 1024 * 1024)
    throw Error('请选择 20 MB 以内的 JPEG、PNG、WebP 或手机实拍照片')
  const image = new Image()
  image.src = URL.createObjectURL(file)
  try {
    await image.decode()
    const canvas = document.createElement('canvas')
    const scale = Math.min(1, 1200 / Math.max(image.naturalWidth, image.naturalHeight))
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.84))
    if (!blob) throw Error()
    return blob
  } catch {
    throw Error('浏览器无法读取这张照片，请换一张或转为 JPEG')
  } finally {
    URL.revokeObjectURL(image.src)
  }
}

export function bindPhoto(form, d) {
  const input = form.querySelector('[type=file]')
  const preview = form.querySelector('img')
  const remove = form.querySelector('.remove-shot')
  const message = form.querySelector('output')
  const submit = form.querySelector('.primary')
  let draft
  function display(url) {
    preview.hidden = remove.hidden = !url
    if (url) preview.src = url
    else preview.removeAttribute('src')
  }
  function release() {
    if (draft) URL.revokeObjectURL(draft)
    draft = null
  }
  form.release = release
  display(shot(d))
  form.querySelector('.choose-shot').onclick = () => input.click()
  remove.onclick = () => {
    release()
    form.picture = null
    display(null)
    message.textContent = '保存后移除这张照片'
  }
  input.onchange = async () => {
    const file = input.files[0]
    if (!file) return
    input.value = ''
    submit.disabled = remove.disabled = input.disabled = true
    message.textContent = '正在处理照片…'
    try {
      const blob = await compress(file)
      if (!form.isConnected || !form.closest('dialog').open) return
      release()
      form.picture = blob
      draft = URL.createObjectURL(blob)
      display(draft)
      message.textContent = '已压缩 · 仅保存在本机，保存菜品后生效'
    } catch (error) {
      message.textContent = error.message
    } finally {
      submit.disabled = remove.disabled = input.disabled = false
    }
  }
}
