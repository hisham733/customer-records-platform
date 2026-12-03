import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'

import { DialogProvider, useDialog } from '../src/lib/dialog'

function Trigger() {
  const { confirm, prompt } = useDialog()
  const [result, setResult] = useState('')

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          void confirm({ title: 'Delete?', description: 'Sure?', destructive: true }).then(
            (value) => setResult(String(value)),
          )
        }}
      >
        Delete
      </button>
      <button
        type="button"
        onClick={() => {
          void prompt({ title: 'Reset?', label: 'New password', minLength: 3 }).then((value) =>
            setResult(value ?? 'null'),
          )
        }}
      >
        Reset
      </button>
      <span data-testid="result">{result}</span>
    </div>
  )
}

describe('DialogProvider', () => {
  it('resolves confirm true/false from the accessible sheet', async () => {
    render(
      <DialogProvider>
        <Trigger />
      </DialogProvider>,
    )

    fireEvent.click(screen.getByText('Delete'))
    const dialog = await screen.findByRole('dialog')
    expect(within(dialog).getByText('Delete?')).toBeInTheDocument()
    fireEvent.click(within(dialog).getByText('إلغاء'))
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('false'))

    fireEvent.click(screen.getByText('Delete'))
    const again = await screen.findByRole('dialog')
    fireEvent.click(within(again).getByText('تأكيد'))
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('true'))
  })


  it('traps focus and closes on Escape', async () => {
    render(
      <DialogProvider>
        <Trigger />
      </DialogProvider>,
    )

    fireEvent.click(screen.getByText('Delete'))
    const dialog = await screen.findByRole('dialog')
    expect(dialog.contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('false'))
  })

  it('collects a prompt value', async () => {
    render(
      <DialogProvider>
        <Trigger />
      </DialogProvider>,
    )

    fireEvent.click(screen.getByText('Reset'))
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('New password'), { target: { value: 'abc' } })
    fireEvent.click(within(dialog).getByText('تأكيد'))
    await waitFor(() => expect(screen.getByTestId('result')).toHaveTextContent('abc'))
  })
})
