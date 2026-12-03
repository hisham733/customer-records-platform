import { useCallback, useEffect, useState } from 'react'

import UserForm, { type UserFormValues } from '../components/UserForm'
import UserTable from '../components/UserTable'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import Chip from '../components/ui/Chip'
import {
  createUser,
  deleteUser,
  listUsers,
  resetUserPassword,
  roleLabel,
  updateUser,
  type User,
  permissionLabel,
} from '../lib/api'
import { useDialog } from '../lib/dialog'
import { errorMessage } from '../lib/errorMessages'
import { useMediaQuery } from '../lib/useMediaQuery'

export default function UsersPage() {
  const { confirm, prompt, toast } = useDialog()
  const isDesktop = useMediaQuery('(min-width: 640px)')
  const [users, setUsers] = useState<User[]>([])
  const [editing, setEditing] = useState<User | null>(null)
  const [showForm, setShowForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setUsers(await listUsers())
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تحميل المستخدمين.'))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleSubmit(values: UserFormValues) {
    setBusy(true)
    setError(null)
    try {
      if (editing) {
        await updateUser(editing.id, {
          full_name: values.full_name,
          role: values.role,
          permissions: values.role === 'admin' ? [] : values.permissions,
        })
      } else {
        await createUser({
          username: values.username,
          full_name: values.full_name,
          role: values.role,
          permissions: values.permissions,
          password: values.password ?? '',
        })
      }
      setShowForm(false)
      setEditing(null)
      await load()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر حفظ المستخدم.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleToggleActive(user: User) {
    setBusy(true)
    setError(null)
    try {
      await updateUser(user.id, { is_active: !user.is_active })
      await load()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر تحديث حالة المستخدم.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleResetPassword(user: User) {
    const next = await prompt({
      title: 'إعادة تعيين كلمة المرور',
      description: 'سيُطلب من المستخدم تعيين كلمة مرور جديدة عند تسجيل الدخول التالي.',
      label: `كلمة مرور جديدة لـ ${user.username}`,
      type: 'password',
      minLength: 12,
      confirmLabel: 'إعادة التعيين',
    })
    if (next === null) return
    setBusy(true)
    setError(null)
    try {
      await resetUserPassword(user.id, next)
      toast('تمت إعادة تعيين كلمة المرور. سيُطلب من المستخدم تعيين كلمة جديدة عند الدخول.')
      await load()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر إعادة تعيين كلمة المرور.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(user: User) {
    const ok = await confirm({
      title: 'حذف الحساب',
      description: `حذف ${user.username}؟ لا يمكن التراجع عن هذا الإجراء.`,
      confirmLabel: 'حذف الحساب',
      destructive: true,
    })
    if (!ok) return
    setBusy(true)
    setError(null)
    try {
      await deleteUser(user.id)
      await load()
    } catch (caught) {
      setError(errorMessage(caught, 'تعذر حذف الحساب.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-v2-ink">
            المستخدمون
          </h1>
          <p className="text-sm text-v2-ink-2">
            الأدوار والصلاحيات. تُطبَّق التغييرات عند الإجراء التالي للمستخدم.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null)
            setShowForm(true)
            setError(null)
          }}
        >
          حساب جديد
        </Button>
      </header>

      {error ? (
        <p
          role="alert"
          className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {error}
        </p>
      ) : null}

      {showForm ? (
        <UserForm
          initial={editing}
          busy={busy}
          error={error}
          onSubmit={handleSubmit}
          onCancel={() => {
            setShowForm(false)
            setEditing(null)
            setError(null)
          }}
        />
      ) : null}

      {isDesktop ? (
        <UserTable
          users={users}
          busy={busy}
          onEdit={(user) => {
            setEditing(user)
            setShowForm(true)
            setError(null)
          }}
          onResetPassword={(user) => void handleResetPassword(user)}
          onToggleActive={(user) => void handleToggleActive(user)}
          onDelete={(user) => void handleDelete(user)}
        />
      ) : (
        <ul className="space-y-2">
          {users.map((user) => (
            <li key={user.id}>
              <Card className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-v2-ink">{user.full_name}</p>
                    <p className="text-xs text-v2-ink-3">@{user.username}</p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-1">
                    <Chip tone={user.role === 'admin' ? 'brand' : 'neutral'}>{roleLabel(user.role)}</Chip>
                    {!user.is_active ? <Chip tone="warning">غير نشط</Chip> : null}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {user.role === 'admin' ? (
                    <Chip>كل الصلاحيات</Chip>
                  ) : user.permissions.length === 0 ? (
                    <Chip>بلا صلاحيات</Chip>
                  ) : (
                    user.permissions.map((permission) => (
                      <Chip key={permission}>{permissionLabel(permission)}</Chip>
                    ))
                  )}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="secondary" size="sm" disabled={busy} onClick={() => {
                    setEditing(user)
                    setShowForm(true)
                    setError(null)
                  }}>
                    تعديل
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => void handleResetPassword(user)}>
                    إعادة تعيين كلمة المرور
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => void handleToggleActive(user)}>
                    {user.is_active ? 'إيقاف' : 'تفعيل'}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy}
                    className="text-rose-700 dark:text-rose-300"
                    onClick={() => void handleDelete(user)}
                  >
                    حذف
                  </Button>
                </div>
              </Card>
            </li>
          ))}
          {users.length === 0 ? (
            <li className="rounded-xl border border-dashed border-v2-line p-4 text-sm text-v2-ink-3 dark:border-v2-line dark:text-v2-ink-3">
              لا توجد حسابات.
            </li>
          ) : null}
        </ul>
      )}
    </div>
  )
}
