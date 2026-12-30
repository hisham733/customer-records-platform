import { act, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { SearchSyncProvider, useSearchSync } from '../src/lib/searchSync'

function LocationProbe() {
  const location = useLocation()
  return <output data-testid="location-search">{location.search}</output>
}

function LinkProbe() {
  const { filters, linkFor } = useSearchSync()
  return (
    <>
      <span>{filters.name}</span>
      <a href={linkFor('/owners')}>owners</a>
    </>
  )
}

class FakeBroadcastChannel {
  static last: FakeBroadcastChannel | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  postMessage = vi.fn()
  close = vi.fn()

  constructor() {
    FakeBroadcastChannel.last = this
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
  FakeBroadcastChannel.last = null
})

describe('search sync', () => {
  it('builds app-page links from the shared search', () => {
    render(
      <MemoryRouter initialEntries={['/customers?name=Ali&block=21&house=41&size=100']}>
        <SearchSyncProvider>
          <LinkProbe />
        </SearchSyncProvider>
      </MemoryRouter>,
    )

    expect(screen.getByText('Ali')).toBeInTheDocument()
    expect(screen.getByText('owners')).toHaveAttribute(
      'href',
      '/owners?q=Ali&block=21&size=100',
    )
  })

  it('applies a search broadcast from another tab', async () => {
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel)

    render(
      <MemoryRouter initialEntries={['/customers?name=Ali']}>
        <SearchSyncProvider>
          <LocationProbe />
        </SearchSyncProvider>
      </MemoryRouter>,
    )

    await waitFor(() => expect(FakeBroadcastChannel.last).not.toBeNull())
    act(() => {
      FakeBroadcastChannel.last?.onmessage?.({
        data: {
          source: 'other-tab',
          filters: {
            name: 'Siti',
            block: '4',
            house: '',
            location: '',
            phone: '',
            size: 20,
          },
        },
      } as MessageEvent)
    })

    await waitFor(() => {
      const params = new URLSearchParams(screen.getByTestId('location-search').textContent ?? '')
      expect(params.get('name')).toBe('Siti')
      expect(params.get('block')).toBe('4')
      expect(params.get('page')).toBeNull()
    })
  })
})
