import type { ButtonHTMLAttributes } from 'react'

import { cn } from '../../lib/cn'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string
}

export default function IconButton({ label, className, type = 'button', ...props }: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={cn(
        'inline-flex h-11 w-11 items-center justify-center rounded-[10px] text-v2-ink-2 transition duration-150 hover:bg-v2-muted hover:text-v2-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-v2-action/40',
        className,
      )}
      {...props}
    />
  )
}
