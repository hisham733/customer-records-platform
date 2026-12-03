import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import StyleGuidePage from '../src/v2/StyleGuidePage'

function renderPage() {
  return render(
    <MemoryRouter>
      <StyleGuidePage />
    </MemoryRouter>,
  )
}

describe('StyleGuidePage', () => {
  it('renders the foundations and switches to components', () => {
    renderPage()

    expect(screen.getByText('نظام التصميم v2')).toBeInTheDocument()
    expect(screen.getByText('الأسطح والنصوص')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'المكوّنات' }))
    expect(screen.getByText('الأزرار')).toBeInTheDocument()
  })

  it('toggles theme and motion on the showcase root', () => {
    const { container } = renderPage()
    const root = container.querySelector('[data-motion]')

    expect(root).not.toBeNull()
    expect(root).toHaveAttribute('data-theme', 'light')
    expect(root).toHaveAttribute('data-motion', 'on')

    fireEvent.click(screen.getByRole('button', { name: 'داكن' }))
    expect(root).toHaveAttribute('data-theme', 'dark')

    fireEvent.click(screen.getByRole('button', { name: 'الحركة مفعّلة' }))
    expect(root).toHaveAttribute('data-motion', 'off')
  })

  it('shows the login and home mockups', () => {
    renderPage()

    fireEvent.click(screen.getByRole('button', { name: 'الشاشات' }))
    expect(screen.getByText('دخول آمن')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: /الرئيسية/ }))
    expect(screen.getByText('صباح الخير، أحمد')).toBeInTheDocument()
  })
})
