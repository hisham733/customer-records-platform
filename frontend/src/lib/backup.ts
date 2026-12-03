import { apiRequest } from './api'

export type BackupState = 'ok' | 'stale' | 'failed' | 'missing' | 'running' | 'disabled'

export const BACKUP_STATE_LABELS: Record<BackupState, string> = {
  ok: 'سليم',
  stale: 'قديم',
  failed: 'فاشل',
  missing: 'مفقود',
  running: 'قيد التشغيل',
  disabled: 'متوقف',
}

export interface BackupSettings {
  enabled: boolean
  schedule_time: string
  retention_sets: number
  version: number
  updated_at: string
  updated_by: string | null
  updated_by_name: string | null
}

export interface BackupSettingsUpdate {
  enabled: boolean
  schedule_time: string
  retention_sets: number
}

export interface BackupChecks {
  database_dump_ok: boolean
  attachments_ok: boolean
  legacy_import_ok: boolean
  manifest_ok: boolean
}

export interface BackupLastSuccess {
  set_name: string
  finished_at: string
  age_hours: number
  app_version: string | null
  db_revision: string | null
  customers: number
  attachments: number
  legacy_files: number
  duration_seconds: number
  verified: boolean
}

export interface BackupLastAttempt {
  set_name: string | null
  status: string
  finished_at: string | null
  error: string | null
  checks: BackupChecks | null
}

export interface BackupScheduler {
  checked_at: string | null
  age_minutes: number | null
  state: string | null
  next_due_at: string | null
  reason: string | null
  error: string | null
  policy_version: number | null
  stale: boolean
}

export interface BackupWarning {
  code: string
  message: string
}

export interface BackupStatus {
  state: BackupState
  enabled: boolean
  schedule_time: string
  retention_sets: number
  backup_root: string
  read_only: boolean
  next_due_at: string | null
  last_success: BackupLastSuccess | null
  last_attempt: BackupLastAttempt | null
  scheduler: BackupScheduler | null
  warnings: BackupWarning[]
}

export async function getBackupSettings(): Promise<BackupSettings> {
  return apiRequest<BackupSettings>('/api/backup/settings')
}

export async function saveBackupSettings(payload: BackupSettingsUpdate): Promise<BackupSettings> {
  return apiRequest<BackupSettings>('/api/backup/settings', {
    method: 'PUT',
    body: JSON.stringify(payload),
  })
}

export async function getBackupStatus(): Promise<BackupStatus> {
  return apiRequest<BackupStatus>('/api/backup/status')
}

export function backupStateLabel(state: string): string {
  return BACKUP_STATE_LABELS[state as BackupState] ?? state
}

export interface BackupSet {
  set_name: string
  status: string
  label: string | null
  finished_at: string | null
  app_version: string | null
  db_revision: string | null
  customers: number
  attachments: number
  legacy_files: number
  size_bytes: number
}

export interface BackupSets {
  sets: BackupSet[]
}

export interface BackupRestoreState {
  status: 'idle' | 'running' | 'success' | 'failed'
  set_name: string | null
  safety_set: string | null
  step: string | null
  message: string | null
  actor: string | null
  started_at: string | null
  finished_at: string | null
}

export async function listBackupSets(): Promise<BackupSets> {
  return apiRequest<BackupSets>('/api/backup/sets')
}

export async function startBackupRestore(setName: string): Promise<BackupRestoreState> {
  return apiRequest<BackupRestoreState>('/api/backup/restore', {
    method: 'POST',
    body: JSON.stringify({ set_name: setName, confirmation: setName }),
  })
}

export async function getRestoreState(): Promise<BackupRestoreState> {
  return apiRequest<BackupRestoreState>('/api/backup/restore/status')
}
