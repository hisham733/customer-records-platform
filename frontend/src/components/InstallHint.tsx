import { Download } from 'lucide-react'

import Card from './ui/Card'

export default function InstallHint({ compact = false }: { compact?: boolean }) {
  return (
    <Card className={compact ? 'p-3' : 'p-4'}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand/15 text-brand">
          <Download className="h-4 w-4" />
        </span>
        <div>
          <p className="font-semibold text-v2-ink">ثبّت التطبيق على هذا الهاتف</p>
          <ul className="mt-1 space-y-1 text-xs text-v2-ink-2">
            <li>iPhone: Safari ← مشاركة ← إضافة إلى الشاشة الرئيسية.</li>
            <li>Android: قائمة Chrome ← تثبيت التطبيق / إضافة إلى الشاشة الرئيسية.</li>
            <li>بعد تغيير الشعار، أزل التطبيق وأعد إضافته لتحديث الأيقونة.</li>
          </ul>
        </div>
      </div>
    </Card>
  )
}
