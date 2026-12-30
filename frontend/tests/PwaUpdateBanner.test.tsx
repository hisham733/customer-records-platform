import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import PwaUpdateBanner from '../src/components/PwaUpdateBanner'

let controllerChange: (() => void) | null = null

beforeEach(() => {
  controllerChange = null
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      addEventListener: (type: string, handler: () => void) => {
        if (type === 'controllerchange') controllerChange = handler
      },
      removeEventListener: vi.fn(),
      getRegistration: async () => ({ update: async () => undefined }),
    },
  })
})

describe('PwaUpdateBanner', () => {
  it('appears only on the Home page', () => {
    const login = render(
      <MemoryRouter initialEntries={['/login']}>
        <PwaUpdateBanner />
      </MemoryRouter>,
    )
    act(() => controllerChange?.())
    expect(screen.queryByText(/تحديث جديد جاهز/)).not.toBeInTheDocument()
    login.unmount()

    render(
      <MemoryRouter initialEntries={['/']}>
        <PwaUpdateBanner />
      </MemoryRouter>,
    )
    act(() => controllerChange?.())
    expect(screen.getByText(/تحديث جديد جاهز/)).toBeInTheDocument()
  })
})
