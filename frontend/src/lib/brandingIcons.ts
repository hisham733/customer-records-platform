const MAX_LOGO_BYTES = 2 * 1024 * 1024
const ACCEPTED = ['image/png', 'image/jpeg', 'image/svg+xml']

export interface GeneratedBrandingIcons {
  logo: File
  icons: Record<string, File>
}

function isAccepted(file: File): boolean {
  if (ACCEPTED.includes(file.type)) {
    return true
  }
  return /\.(png|jpe?g|svg)$/i.test(file.name)
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('تعذر قراءة الشعار.'))
    reader.readAsDataURL(file)
  })
}

function loadImage(source: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('تعذر فك ترميز الشعار كصورة.'))
    image.src = source
  })
}

function renderIcon(image: HTMLImageElement, size: number, scale: number, name: string): Promise<File> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) {
      reject(new Error('هذا المتصفح لا يستطيع تجهيز أيقونة التطبيق.'))
      return
    }
    context.fillStyle = '#F7F1E6'
    context.fillRect(0, 0, size, size)
    const target = size * scale
    const ratio = Math.min(target / image.width, target / image.height)
    const width = image.width * ratio
    const height = image.height * ratio
    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('تعذر توليد أيقونة التطبيق.'))
        return
      }
      resolve(new File([blob], name, { type: 'image/png' }))
    }, 'image/png')
  })
}

export async function generateBrandingIcons(file: File): Promise<GeneratedBrandingIcons> {
  if (!isAccepted(file)) {
    throw new Error('اختر شعاراً بصيغة PNG أو JPEG أو SVG.')
  }
  if (file.size > MAX_LOGO_BYTES) {
    throw new Error('يجب ألا يتجاوز حجم الشعار 2 م.ب.')
  }
  const source = await readFile(file)
  const image = await loadImage(source)
  if (!image.width || !image.height) {
    throw new Error('الشعار لا يحتوي محتوى مرئياً.')
  }
  const logo = await renderIcon(image, 512, 0.82, 'logo.png')
  const icons = {
    '180': await renderIcon(image, 180, 0.78, 'icon-180.png'),
    '192': await renderIcon(image, 192, 0.78, 'icon-192.png'),
    '512': await renderIcon(image, 512, 0.78, 'icon-512.png'),
    maskable: await renderIcon(image, 512, 0.58, 'icon-maskable-512.png'),
  }
  return { logo, icons }
}
