import type { ReactNode } from 'react'

import { mapUrl, opensNativeMapApp } from '../lib/geo'

export default function MapLink({
  latitude,
  longitude,
  className,
  children,
}: {
  latitude: number
  longitude: number
  className?: string
  children: ReactNode
}) {
  const native = opensNativeMapApp()
  return (
    <a
      href={mapUrl(latitude, longitude)}
      target={native ? undefined : '_blank'}
      rel={native ? undefined : 'noreferrer'}
      className={className}
    >
      {children}
    </a>
  )
}
