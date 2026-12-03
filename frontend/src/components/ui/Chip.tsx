import type { ReactNode } from 'react'

import { Badge } from '../../v2/kit'

type Tone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger'

const tones = {
  neutral: 'neutral',
  brand: 'navy',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
} as const

export default function Chip({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode
  tone?: Tone
  className?: string
}) {
  return (
    <Badge tone={tones[tone]} className={className}>
      {children}
    </Badge>
  )
}
