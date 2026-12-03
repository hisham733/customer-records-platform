import { render } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router-dom'

import { BrandingProvider } from '../src/lib/branding'
import { DialogProvider } from '../src/lib/dialog'
import { SettingsProvider } from '../src/lib/settings'

export function renderWithProviders(ui: ReactElement, route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <BrandingProvider>
        <SettingsProvider>
          <DialogProvider>{ui}</DialogProvider>
        </SettingsProvider>
      </BrandingProvider>
    </MemoryRouter>,
  )
}
