import type { ReactNode } from 'react'

import { EmptyState as V2EmptyState } from '../../v2/kit'

export default function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return <V2EmptyState title={title} description={description} action={action} />
}
