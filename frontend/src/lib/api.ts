export type PartState = 'running' | 'failed' | 'unknown'

export interface PartStatus {
  state: PartState
  detail: string | null
  path?: string
}

export interface SystemStatus {
  version: string
  server_time: string
  parts: Record<string, PartStatus>
  disk_free_bytes: number | null
  offline_ok: boolean
}

export type Role = 'admin' | 'user'

export interface User {
  id: string
  username: string
  full_name: string
  role: Role
  permissions: string[]
  is_active: boolean
  must_change_password: boolean
  failed_login_count: number
  locked_until: string | null
  created_at: string
  updated_at: string
  created_by: string | null
  updated_by: string | null
}

export interface UserCreatePayload {
  username: string
  full_name: string
  role: Role
  permissions: string[]
  password: string
}

export interface UserUpdatePayload {
  full_name?: string
  role?: Role
  is_active?: boolean
  permissions?: string[]
}

export class ApiError extends Error {
  status: number
  code: string
  context: Record<string, unknown>

  constructor(status: number, code: string, message: string, context: Record<string, unknown> = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.context = context
  }
}

async function readBody(response: Response): Promise<Record<string, unknown> | null> {
  const text = await response.text()
  if (!text) {
    return null
  }
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return null
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    credentials: 'same-origin',
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers ?? {}),
    },
  })

  const body = await readBody(response)
  if (!response.ok) {
    const code = typeof body?.code === 'string' ? body.code : `http_${response.status}`
    const detail = typeof body?.detail === 'string' ? body.detail : `HTTP ${response.status}`
    const context =
      body?.context && typeof body.context === 'object'
        ? (body.context as Record<string, unknown>)
        : {}
    throw new ApiError(response.status, code, detail, context)
  }
  return (body as T) ?? (null as T)
}

export async function fetchStatus(): Promise<SystemStatus> {
  const response = await fetch('/api/status', {
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
  const body = await readBody(response)
  if (!response.ok && response.status !== 503) {
    const code = typeof body?.code === 'string' ? body.code : `http_${response.status}`
    const detail = typeof body?.detail === 'string' ? body.detail : `HTTP ${response.status}`
    throw new ApiError(response.status, code, detail)
  }
  return body as unknown as SystemStatus
}

export async function fetchMe(): Promise<User> {
  const body = await apiRequest<{ user: User }>('/api/auth/me')
  return body.user
}

export async function login(username: string, password: string): Promise<User> {
  const body = await apiRequest<{ user: User }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
  return body.user
}

export async function logout(): Promise<void> {
  await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
  })
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiRequest<null>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  })
}

export async function listUsers(): Promise<User[]> {
  const body = await apiRequest<{ users: User[] }>('/api/users')
  return body.users
}

export async function createUser(payload: UserCreatePayload): Promise<User> {
  return apiRequest<User>('/api/users', { method: 'POST', body: JSON.stringify(payload) })
}

export async function updateUser(id: string, payload: UserUpdatePayload): Promise<User> {
  return apiRequest<User>(`/api/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) })
}

export async function deleteUser(id: string): Promise<void> {
  await apiRequest<null>(`/api/users/${id}`, { method: 'DELETE' })
}

export async function resetUserPassword(id: string, newPassword: string): Promise<void> {
  await apiRequest<null>(`/api/users/${id}/reset-password`, {
    method: 'POST',
    body: JSON.stringify({ new_password: newPassword }),
  })
}

export const PERMISSIONS: { flag: string; label: string }[] = [
  { flag: 'customers.view', label: 'عرض العملاء' },
  { flag: 'customers.create', label: 'إضافة العملاء' },
  { flag: 'customers.edit', label: 'تعديل العملاء' },
  { flag: 'customers.delete', label: 'حذف العملاء' },
  { flag: 'attachments.view', label: 'عرض المستندات' },
  { flag: 'attachments.upload', label: 'تحميل المستندات' },
  { flag: 'attachments.delete', label: 'حذف المستندات' },
  { flag: 'attachments.merge', label: 'دمج المستندات' },
  { flag: 'excel.export', label: 'تصدير البيانات' },
  { flag: 'excel.import', label: 'استيراد البيانات' },
]


export function roleLabel(role: Role): string {
  return role === 'admin' ? 'مدير' : 'مستخدم'
}

export function permissionLabel(flag: string): string {
  return PERMISSIONS.find((permission) => permission.flag === flag)?.label ?? flag
}
