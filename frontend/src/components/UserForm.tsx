import { useState, type FormEvent } from 'react'

import { PERMISSIONS, type Role, type User } from '../lib/api'
import Button from './ui/Button'
import Card from './ui/Card'
import { Field, inputClass } from './ui/Field'

export interface UserFormValues {
  username: string
  full_name: string
  role: Role
  permissions: string[]
  password?: string
}

interface UserFormProps {
  initial: User | null
  busy: boolean
  error: string | null
  onSubmit: (values: UserFormValues) => Promise<void>
  onCancel: () => void
}

export default function UserForm({ initial, busy, error, onSubmit, onCancel }: UserFormProps) {
  const [username, setUsername] = useState(initial?.username ?? '')
  const [fullName, setFullName] = useState(initial?.full_name ?? '')
  const [role, setRole] = useState<Role>(initial?.role ?? 'user')
  const [permissions, setPermissions] = useState<string[]>(initial?.permissions ?? [])
  const [password, setPassword] = useState('')

  const isEdit = initial !== null

  function togglePermission(flag: string) {
    setPermissions((current) =>
      current.includes(flag) ? current.filter((value) => value !== flag) : [...current, flag],
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    await onSubmit({
      username: username.trim(),
      full_name: fullName.trim(),
      role,
      permissions: role === 'admin' ? [] : permissions,
      ...(isEdit ? {} : { password }),
    })
  }

  return (
    <Card className="p-5">
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
        <h3 className="font-serif text-xl font-bold text-v2-ink">
          {isEdit ? `تعديل ${initial?.username}` : 'حساب جديد'}
        </h3>

        {!isEdit ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="اسم المستخدم" htmlFor="user-username">
              <input
                id="user-username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
                required
                minLength={3}
                maxLength={50}
                className={inputClass}
              />
            </Field>
            <Field label="كلمة المرور الأولية" htmlFor="user-password" hint="12 حرفاً على الأقل.">
              <input
                id="user-password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                minLength={12}
                className={inputClass}
              />
            </Field>
          </div>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="الاسم الكامل" htmlFor="user-full-name">
            <input
              id="user-full-name"
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <Field label="الدور" htmlFor="user-role">
            <select
              id="user-role"
              value={role}
              onChange={(event) => setRole(event.target.value as Role)}
              className={inputClass}
            >
              <option value="user">مستخدم</option>
              <option value="admin">مدير</option>
            </select>
          </Field>
        </div>

        {role === 'admin' ? (
          <p className="text-sm text-v2-ink-2">
            المدير يملك كل الصلاحيات ويدير الحسابات.
          </p>
        ) : (
          <fieldset className="text-sm">
            <legend className="font-medium text-v2-ink">الصلاحيات</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {PERMISSIONS.map((permission) => (
                <label key={permission.flag} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={permissions.includes(permission.flag)}
                    onChange={() => togglePermission(permission.flag)}
                    className="h-4 w-4 rounded border-v2-line text-brand focus:ring-brand"
                  />
                  <span>{permission.label}</span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-v2-ink-3">
              تُضاف صلاحية العرض تلقائياً عند منح إجراء مرتبط.
            </p>
          </fieldset>
        )}

        {error ? (
          <p
            role="alert"
            className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="submit" disabled={busy}>
            {busy ? 'جارٍ الحفظ...' : isEdit ? 'حفظ التغييرات' : 'إنشاء الحساب'}
          </Button>
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>
            إلغاء
          </Button>
        </div>
      </form>
    </Card>
  )
}
