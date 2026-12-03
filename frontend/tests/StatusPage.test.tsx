import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import StatusPage from '../src/pages/StatusPage'

const statusBody = {
  version: '0.1.0',
  server_time: '2026-11-23T18:12:04+08:00',
  parts: {
    backend: { state: 'running', detail: null },
    database: { state: 'running', detail: null },
    attach_store: { state: 'running', detail: null, path: '/data/attachments' },
    legacy_import: { state: 'running', detail: null, path: '/data/legacy-import' },
  },
  disk_free_bytes: 1024,
  offline_ok: true,
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('StatusPage', () => {
  it('renders parts and the reachable badge', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify(statusBody), { status: 200 })),
    )

    render(<StatusPage />)

    expect(await screen.findByText('النظام متاح')).toBeInTheDocument()
    expect(screen.getByText('قاعدة البيانات')).toBeInTheDocument()
    expect(screen.getByText('مخزن المستندات')).toBeInTheDocument()
    expect(screen.getByText('يعمل دون اتصال')).toBeInTheDocument()
  })

  it('shows an unreachable state when the request fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down')
      }),
    )

    render(<StatusPage />)

    expect(await screen.findByText('النظام غير متاح')).toBeInTheDocument()
  })
})
