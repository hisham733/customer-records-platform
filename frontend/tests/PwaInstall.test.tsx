import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import indexHtml from '../index.html?raw'
import viteConfig from '../vite.config.ts?raw'
import InstallHint from '../src/components/InstallHint'

describe('PWA install surface', () => {
  it('renders the iOS, Android, and reinstall guidance', () => {
    render(<InstallHint />)
    expect(screen.getByText('ثبّت التطبيق على هذا الهاتف')).toBeInTheDocument()
    expect(screen.getByText(/Safari ← مشاركة ← إضافة إلى الشاشة الرئيسية/)).toBeInTheDocument()
    expect(screen.getByText(/قائمة Chrome/)).toBeInTheDocument()
    expect(screen.getByText(/أزل التطبيق وأعد إضافته/)).toBeInTheDocument()
  })

  it('links the dynamic manifest and Apple icon in index.html', () => {
    expect(indexHtml).toContain('/api/branding/manifest.webmanifest')
    expect(indexHtml).toContain('/api/branding/apple-touch-icon.png')
    expect(indexHtml).toContain('viewport-fit=cover')
  })

  it('keeps API and files network-only in the service worker config', () => {
    expect(viteConfig).toContain('NetworkOnly')
    expect(viteConfig).toContain('navigateFallbackDenylist')
    expect(viteConfig).toContain('/^\\/api\\//')
  })
})
