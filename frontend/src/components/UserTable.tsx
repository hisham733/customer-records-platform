import { permissionLabel, roleLabel, type User } from '../lib/api'
import Card from './ui/Card'
import Chip from './ui/Chip'

interface UserTableProps {
  users: User[]
  onEdit: (user: User) => void
  onResetPassword: (user: User) => void
  onToggleActive: (user: User) => void
  onDelete: (user: User) => void
  busy: boolean
}

export default function UserTable({
  users,
  onEdit,
  onResetPassword,
  onToggleActive,
  onDelete,
  busy,
}: UserTableProps) {
  return (
    <Card className="overflow-hidden">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-v2-line text-sm dark:divide-v2-line">
          <thead className="bg-v2-page text-right dark:bg-v2-muted">
            <tr>
              <th className="px-3 py-3 font-semibold">اسم المستخدم</th>
              <th className="px-3 py-3 font-semibold">الاسم</th>
              <th className="px-3 py-3 font-semibold">الدور</th>
              <th className="px-3 py-3 font-semibold">نشط</th>
              <th className="px-3 py-3 font-semibold">الصلاحيات</th>
              <th className="px-3 py-3 font-semibold">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-v2-line dark:divide-v2-line">
            {users.map((user) => (
              <tr key={user.id}>
                <td className="px-3 py-3 font-mono">{user.username}</td>
                <td className="px-3 py-3">{user.full_name}</td>
                <td className="px-3 py-3">
                  <Chip tone={user.role === 'admin' ? 'brand' : 'neutral'}>{roleLabel(user.role)}</Chip>
                </td>
                <td className="px-3 py-3">{user.is_active ? 'نعم' : 'لا'}</td>
                <td className="px-3 py-3">
                  {user.role === 'admin' ? (
                    <span className="text-v2-ink-3">كل الصلاحيات</span>
                  ) : user.permissions.length === 0 ? (
                    <span className="text-v2-ink-3">بلا صلاحيات</span>
                  ) : (
                    <span className="flex flex-wrap gap-1">
                      {user.permissions.map((permission) => (
                        <Chip key={permission}>{permissionLabel(permission)}</Chip>
                      ))}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3">
                  <span className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="text-brand underline-offset-2 hover:underline"
                      disabled={busy}
                      onClick={() => onEdit(user)}
                    >
                      تعديل
                    </button>
                    <button
                      type="button"
                      className="text-brand underline-offset-2 hover:underline"
                      disabled={busy}
                      onClick={() => onResetPassword(user)}
                    >
                      إعادة تعيين كلمة المرور
                    </button>
                    <button
                      type="button"
                      className="text-brand underline-offset-2 hover:underline"
                      disabled={busy}
                      onClick={() => onToggleActive(user)}
                    >
                      {user.is_active ? 'إيقاف' : 'تفعيل'}
                    </button>
                    <button
                      type="button"
                      className="text-rose-700 underline-offset-2 hover:underline disabled:opacity-50 dark:text-rose-300"
                      disabled={busy}
                      onClick={() => onDelete(user)}
                    >
                      حذف
                    </button>
                  </span>
                </td>
              </tr>
            ))}
            {users.length === 0 ? (
              <tr>
                <td className="px-3 py-4 text-v2-ink-3" colSpan={6}>
                  لا توجد حسابات.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
