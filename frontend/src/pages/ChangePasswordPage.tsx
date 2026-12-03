import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import Button from '../components/ui/Button'
import { Field, inputClass } from '../components/ui/Field'
import Logo from '../components/ui/Logo'
import { changePassword } from '../lib/api'
import { useAuth } from '../lib/auth'
import { errorMessage } from '../lib/errorMessages'

export default function ChangePasswordPage() {
  const { user, refresh } = useAuth()
  const navigate = useNavigate()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setMessage(null)
    if (newPassword !== confirmPassword) {
      setMessage('كلمتا المرور الجديدتان غير متطابقتين.')
      return
    }
    setBusy(true)
    try {
      await changePassword(currentPassword, newPassword)
      await refresh()
      navigate('/customers', { replace: true })
    } catch (error) {
      setMessage(errorMessage(error, 'تعذر تغيير كلمة المرور. حاول مرة أخرى.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="safe-top flex min-h-dvh items-center justify-center bg-v2-page px-4 py-10 dark:bg-v2-page">
      <div className="w-full max-w-md rounded-2xl border border-v2-line bg-v2-card p-6 shadow-v2-sm dark:border-v2-line dark:bg-v2-card">
        <Logo size="md" />
        <h1 className="mt-5 font-serif text-2xl font-bold text-v2-ink">
          تغيير كلمة المرور
        </h1>
        {user?.must_change_password ? (
          <p className="mt-1 text-sm text-amber-700 dark:text-amber-300">
            عيّن كلمة مرور جديدة قبل استخدام النظام.
          </p>
        ) : null}
        <p className="mt-1 text-sm text-v2-ink-2">
          ستُسجَّل الخروج من الأجهزة الأخرى المسجّلة بهذا الحساب.
        </p>

        <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-4">
          <Field label="كلمة المرور الحالية" htmlFor="current-password">
            <input
              id="current-password"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              className={inputClass}
              required
            />
          </Field>
          <Field label="كلمة المرور الجديدة" htmlFor="new-password" hint="12 حرفاً على الأقل.">
            <input
              id="new-password"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              minLength={12}
              className={inputClass}
              required
            />
          </Field>
          <Field label="تأكيد كلمة المرور الجديدة" htmlFor="confirm-password">
            <input
              id="confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              minLength={12}
              className={inputClass}
              required
            />
          </Field>
          {message ? (
            <p
              role="alert"
              className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
            >
              {message}
            </p>
          ) : null}
          <Button type="submit" fullWidth size="lg" disabled={busy}>
            {busy ? 'جارٍ الحفظ...' : 'تعيين كلمة المرور'}
          </Button>
        </form>
      </div>
    </main>
  )
}
