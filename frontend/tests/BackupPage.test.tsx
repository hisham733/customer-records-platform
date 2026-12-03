import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import BackupPage from '../src/pages/BackupPage'
import { getBackupSettings, getBackupStatus, saveBackupSettings } from '../src/lib/backup'

const toast = vi.fn()
vi.mock('../src/lib/dialog', () => ({ useDialog: () => ({ toast }) }))
vi.mock('../src/lib/backup', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/backup')>()
  return {
    ...actual,
    getBackupSettings: vi.fn(),
    getBackupStatus: vi.fn(),
    saveBackupSettings: vi.fn(),
    listBackupSets: vi.fn().mockResolvedValue({ sets: [] }),
    getRestoreState: vi.fn().mockResolvedValue({
      status: 'idle',
      set_name: null,
      safety_set: null,
      step: null,
      message: null,
      actor: null,
      started_at: null,
      finished_at: null,
    }),
    startBackupRestore: vi.fn(),
  }
})

const mockedSettings = vi.mocked(getBackupSettings)
const mockedStatus = vi.mocked(getBackupStatus)
const mockedSave = vi.mocked(saveBackupSettings)

const settings = {
  enabled: true,
  schedule_time: '02:00',
  retention_sets: 30,
  version: 1,
  updated_at: '2026-11-26T10:00:00Z',
  updated_by: null,
  updated_by_name: null,
}

const status = {
  state: 'ok' as const,
  enabled: true,
  schedule_time: '02:00',
  retention_sets: 30,
  backup_root: '/data/backups',
  read_only: true,
  next_due_at: '2026-11-27T02:00:00+08:00',
  last_success: {
    set_name: '2026-11-26_020000',
    finished_at: '2026-11-26T02:04:12Z',
    age_hours: 8.2,
    app_version: '0.2.0',
    db_revision: '0009',
    customers: 8000,
    attachments: 12000,
    legacy_files: 40,
    duration_seconds: 252,
    verified: true,
  },
  last_attempt: {
    set_name: '2026-11-26_020000',
    status: 'success',
    finished_at: '2026-11-26T02:04:12Z',
    error: null,
    checks: {
      database_dump_ok: true,
      attachments_ok: true,
      legacy_import_ok: true,
      manifest_ok: true,
    },
  },
  scheduler: {
    checked_at: '2026-11-26T10:00:00Z',
    age_minutes: 2,
    state: 'idle',
    next_due_at: '2026-11-27T02:00:00+08:00',
    reason: 'not_due',
    error: null,
    policy_version: 1,
    stale: false,
  },
  warnings: [],
}

beforeEach(() => {
  mockedSettings.mockReset()
  mockedStatus.mockReset()
  mockedSave.mockReset()
  toast.mockReset()
  mockedSettings.mockResolvedValue(settings)
  mockedStatus.mockResolvedValue(status)
  mockedSave.mockResolvedValue({ ...settings, retention_sets: 14, version: 2 })
})

describe('BackupPage', () => {
  it('loads policy/status and saves the Arabic settings', async () => {
    render(<BackupPage />)
    expect(await screen.findByText('سليم')).toBeInTheDocument()
    expect(screen.getByText('2026-11-26_020000')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/وقت النسخ اليومي/), { target: { value: '03:15' } })
    fireEvent.change(screen.getByLabelText(/عدد النسخ الناجحة/), { target: { value: '14' } })
    fireEvent.click(screen.getByRole('button', { name: 'حفظ الإعدادات' }))

    await waitFor(() =>
      expect(mockedSave).toHaveBeenCalledWith({
        enabled: true,
        schedule_time: '03:15',
        retention_sets: 14,
      }),
    )
    expect(toast).toHaveBeenCalledWith('تم حفظ إعدادات النسخ.')
  })

  it('shows the six-state vocabulary and scheduler warning', async () => {
    mockedStatus.mockResolvedValue({
      ...status,
      state: 'stale',
      warnings: [{ code: 'scheduler_stale', message: 'آخر فحص للمجدول أقدم من 30 دقيقة.' }],
      scheduler: { ...status.scheduler, stale: true },
    })
    render(<BackupPage />)
    expect(await screen.findByText('قديم')).toBeInTheDocument()
    expect(screen.getByText('آخر فحص للمجدول أقدم من 30 دقيقة.')).toBeInTheDocument()
  })

  it('shows missing state and never a false healthy state', async () => {
    mockedStatus.mockResolvedValue({
      ...status,
      state: 'missing',
      last_success: null,
      last_attempt: null,
      warnings: [{ code: 'missing_backup', message: 'لا توجد نسخة احتياطية ناجحة بعد.' }],
    })
    render(<BackupPage />)
    expect(await screen.findByText('مفقود')).toBeInTheDocument()
    expect(screen.getByText('لا توجد نسخة احتياطية ناجحة بعد.')).toBeInTheDocument()
    expect(screen.queryByText('سليم')).not.toBeInTheDocument()
  })
})
