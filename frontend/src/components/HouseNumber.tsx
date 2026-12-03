import { cn } from '../lib/cn'

export default function HouseNumber({
  value,
  className,
}: {
  value: string
  className?: string
}) {
  return (
    <bdi dir="ltr" className={cn('inline-block', className)}>
      {value}
    </bdi>
  )
}
