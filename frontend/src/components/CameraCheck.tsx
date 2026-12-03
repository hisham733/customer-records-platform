import { useState } from 'react'

import Button from './ui/Button'
import Card from './ui/Card'

export default function CameraCheck() {
  const [result, setResult] = useState<string | null>(null)
  const secure = typeof window !== 'undefined' && window.isSecureContext

  async function requestCamera() {
    if (!secure) {
      setResult('الوصول إلى الكاميرا يتطلب اتصالاً آمناً (HTTPS).')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      })
      stream.getTracks().forEach((track) => track.stop())
      setResult('تم منح إذن الكاميرا. سمح المتصفح بالوصول إلى الكاميرا.')
    } catch {
      setResult('رُفض إذن الكاميرا أو لا توجد كاميرا متاحة.')
    }
  }

  return (
    <Card className="p-4">
      <h2 className="font-serif text-xl font-bold text-v2-ink">
        فحص الوصول إلى الكاميرا
      </h2>
      <p className="text-sm text-v2-ink-2">
        تشخيص فقط. يتأكد أن المتصفح سيسمح بكاميرا الهاتف على هذا النطاق.
      </p>
      {!secure ? (
        <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          هذه الصفحة لا تُقدَّم عبر اتصال آمن، لذا لا يمكن منح الكاميرا.
        </p>
      ) : null}
      <Button variant="secondary" className="mt-3" onClick={() => void requestCamera()} disabled={!secure}>
        اختبار الوصول إلى الكاميرا
      </Button>
      {result ? (
        <p className="mt-3 text-sm text-v2-ink" role="status">
          {result}
        </p>
      ) : null}
    </Card>
  )
}
