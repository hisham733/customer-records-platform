import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import BlockCombobox from '../src/components/BlockCombobox'
import { listBlocks } from '../src/lib/customers'
import { useMediaQuery } from '../src/lib/useMediaQuery'

vi.mock('../src/lib/customers', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/lib/customers')>()
  return { ...actual, listBlocks: vi.fn() }
})
vi.mock('../src/lib/useMediaQuery', () => ({ useMediaQuery: vi.fn() }))

const mockedListBlocks = vi.mocked(listBlocks)
const mockedMediaQuery = vi.mocked(useMediaQuery)

beforeEach(() => {
  mockedListBlocks.mockReset()
  mockedListBlocks.mockResolvedValue(['1', '2', 'A'])
  mockedMediaQuery.mockReset()
})

describe('BlockCombobox', () => {
  it('renders a native select with the block options on a phone', async () => {
    mockedMediaQuery.mockReturnValue(true)
    const onChange = vi.fn()

    render(
      <BlockCombobox
        value=""
        onChange={onChange}
        placeholder="تصفية بالبلوك"
        ariaLabel="تصفية بالبلوك"
      />,
    )

    const select = screen.getByRole('combobox', { name: 'تصفية بالبلوك' })
    expect(select.tagName).toBe('SELECT')
    expect(await screen.findByRole('option', { name: 'A' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'كل البلوكات' })).toBeInTheDocument()

    fireEvent.change(select, { target: { value: 'A' } })
    expect(onChange).toHaveBeenCalledWith('A')
  })

  it('keeps a selected block that is not in the fetched list', async () => {
    mockedMediaQuery.mockReturnValue(true)

    render(
      <BlockCombobox
        value="99"
        onChange={vi.fn()}
        placeholder="تصفية بالبلوك"
        ariaLabel="تصفية بالبلوك"
      />,
    )

    const select = screen.getByRole('combobox', { name: 'تصفية بالبلوك' }) as HTMLSelectElement
    expect(select.value).toBe('99')
    expect(screen.getByRole('option', { name: '99' })).toBeInTheDocument()
    await waitFor(() => expect(mockedListBlocks).toHaveBeenCalled())
  })

  it('keeps the typed input and datalist on desktop', async () => {
    mockedMediaQuery.mockReturnValue(false)

    const view = render(
      <BlockCombobox
        value=""
        onChange={vi.fn()}
        placeholder="تصفية بالبلوك"
        ariaLabel="تصفية بالبلوك"
      />,
    )

    const input = screen.getByLabelText('تصفية بالبلوك')
    expect(input.tagName).toBe('INPUT')
    expect(input).toHaveAttribute('list')
    await waitFor(() =>
      expect(view.container.querySelectorAll('datalist option')).toHaveLength(3),
    )
    expect(view.container.querySelector('datalist option[value="A"]')).not.toBeNull()
  })
})
