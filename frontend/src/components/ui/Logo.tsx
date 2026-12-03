import { useBranding } from '../../lib/branding'
import { useSettings } from '../../lib/settings'
import { cn } from '../../lib/cn'

export default function Logo({
  size = 'md',
  showText = false,
  className,
}: {
  size?: 'sm' | 'md' | 'lg'
  showText?: boolean
  className?: string
}) {
  const { branding } = useBranding()
  const { settings } = useSettings()
  const dimension = { sm: 'h-8 w-8', md: 'h-10 w-10', lg: 'h-14 w-14' }[size]
  return (
    <span className={cn('flex items-center gap-3', className)}>
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#FBF9F4] ring-1 ring-black/5',
          dimension,
        )}
      >
        <img
          src={branding.logo_url}
          alt={settings.app_name}
          className="h-full w-full object-contain p-1"
        />
      </span>
      {showText ? (
        <span className="font-serif text-lg font-bold tracking-tight text-v2-ink">
          {settings.app_name}
        </span>
      ) : null}
    </span>
  )
}
