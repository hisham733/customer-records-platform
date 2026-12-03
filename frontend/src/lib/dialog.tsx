import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'

import { inputClass } from '../components/ui/Field'
import Button from '../components/ui/Button'
import Sheet from '../components/ui/Sheet'
import { Toast as ToastNotice } from '../v2/kit'

export interface ConfirmOptions {
  title: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
}

export interface PromptOptions {
  title: string
  description?: string
  label: string
  initialValue?: string
  confirmLabel?: string
  cancelLabel?: string
  type?: 'text' | 'password'
  minLength?: number
  inputMode?: 'text' | 'numeric'
}

type ToastTone = 'success' | 'error' | 'info' | 'warning'

interface DialogContextValue {
  confirm: (options: ConfirmOptions) => Promise<boolean>
  prompt: (options: PromptOptions) => Promise<string | null>
  toast: (message: string, tone?: ToastTone) => void
}

type DialogState =
  | { kind: 'confirm'; options: ConfirmOptions; resolve: (value: boolean) => void }
  | { kind: 'prompt'; options: PromptOptions; resolve: (value: string | null) => void }
  | null

const DialogContext = createContext<DialogContextValue>({
  confirm: async () => {
    throw new Error('DialogProvider is missing')
  },
  prompt: async () => {
    throw new Error('DialogProvider is missing')
  },
  toast: () => undefined,
})

function PromptContent({
  options,
  onCancel,
  onConfirm,
}: {
  options: PromptOptions
  onCancel: () => void
  onConfirm: (value: string) => void
}) {
  const [value, setValue] = useState(options.initialValue ?? '')
  const tooShort = Boolean(options.minLength && value.length < (options.minLength ?? 0))

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!tooShort) {
          onConfirm(value)
        }
      }}
      className="space-y-4"
    >
      <label className="block text-sm">
        <span className="font-medium text-ink-700 dark:text-cream-100">{options.label}</span>
        <input
          autoFocus
          type={options.type ?? 'text'}
          inputMode={options.inputMode}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          minLength={options.minLength}
          required
          className={inputClass}
        />
      </label>
      {tooShort ? (
        <p className="text-xs text-rose-700 dark:text-rose-300">
          {options.minLength} حرفاً على الأقل.
        </p>
      ) : null}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel}>
          {options.cancelLabel ?? 'إلغاء'}
        </Button>
        <Button type="submit" disabled={tooShort}>
          {options.confirmLabel ?? 'تأكيد'}
        </Button>
      </div>
    </form>
  )
}

export function DialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DialogState>(null)
  const [toast, setToast] = useState<{ id: number; message: string; tone: ToastTone } | null>(null)
  const toastTimer = useRef<number | null>(null)

  const close = useCallback((value: boolean | string | null) => {
    setState((current) => {
      if (current?.kind === 'confirm') {
        current.resolve(Boolean(value))
      } else if (current?.kind === 'prompt') {
        current.resolve(typeof value === 'string' ? value : null)
      }
      return null
    })
  }, [])

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setState({ kind: 'confirm', options, resolve })
      }),
    [],
  )

  const prompt = useCallback(
    (options: PromptOptions) =>
      new Promise<string | null>((resolve) => {
        setState({ kind: 'prompt', options, resolve })
      }),
    [],
  )

  const showToast = useCallback((message: string, tone: ToastTone = 'info') => {
    setToast({ id: Date.now(), message, tone })
    if (toastTimer.current) {
      window.clearTimeout(toastTimer.current)
    }
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }, [])

  useEffect(
    () => () => {
      if (toastTimer.current) {
        window.clearTimeout(toastTimer.current)
      }
    },
    [],
  )

  const value = useMemo<DialogContextValue>(
    () => ({ confirm, prompt, toast: showToast }),
    [confirm, prompt, showToast],
  )

  const description = state?.options.description
  const title = state?.options.title ?? ''

  return (
    <DialogContext.Provider value={value}>
      {children}
      <Sheet
        open={state !== null}
        onOpenChange={(open) => {
          if (!open) {
            close(state?.kind === 'confirm' ? false : null)
          }
        }}
        title={title}
        description={description}
        footer={
          state?.kind === 'confirm' ? (
            <>
              <Button variant="secondary" onClick={() => close(false)}>
                {state.options.cancelLabel ?? 'إلغاء'}
              </Button>
              <Button
                variant={state.options.destructive ? 'danger' : 'primary'}
                onClick={() => close(true)}
              >
                {state.options.confirmLabel ?? 'تأكيد'}
              </Button>
            </>
          ) : null
        }
      >
        {state?.kind === 'prompt' ? (
          <PromptContent
            options={state.options}
            onCancel={() => close(null)}
            onConfirm={(next) => close(next)}
          />
        ) : null}
      </Sheet>
      {toast ? (
        <div className="pointer-events-none fixed inset-x-0 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-[60] mx-auto flex w-fit max-w-[90vw] justify-center lg:bottom-6">
          <ToastNotice
            key={toast.id}
            tone={toast.tone}
            title={toast.message}
            onClose={() => setToast(null)}
            className="pointer-events-auto"
          />
        </div>
      ) : null}
    </DialogContext.Provider>
  )
}

export function useDialog(): DialogContextValue {
  return useContext(DialogContext)
}
