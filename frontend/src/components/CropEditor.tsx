import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import { moveCrop, resizeCrop, type CropCorner, type CropRect } from '../lib/crop'

interface DragState {
  mode: 'move' | CropCorner
  startX: number
  startY: number
  startCrop: CropRect
}

export default function CropEditor({
  imageUrl,
  crop,
  onChange,
}: {
  imageUrl: string
  crop: CropRect
  onChange: (next: CropRect) => void
}) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<DragState | null>(null)

  useEffect(() => {
    if (drag === null) {
      return
    }
    function handleMove(event: PointerEvent) {
      const container = containerRef.current
      if (container === null || drag === null) {
        return
      }
      const bounds = container.getBoundingClientRect()
      if (bounds.width === 0 || bounds.height === 0) {
        return
      }
      const dx = (event.clientX - drag.startX) / bounds.width
      const dy = (event.clientY - drag.startY) / bounds.height
      if (drag.mode === 'move') {
        onChange(moveCrop(drag.startCrop, dx, dy))
      } else {
        onChange(resizeCrop(drag.startCrop, drag.mode, dx, dy))
      }
    }
    function handleUp() {
      setDrag(null)
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    return () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
    }
  }, [drag, onChange])

  function begin(mode: 'move' | CropCorner, event: ReactPointerEvent) {
    event.preventDefault()
    event.stopPropagation()
    setDrag({
      mode,
      startX: event.clientX,
      startY: event.clientY,
      startCrop: crop,
    })
  }

  const corners: CropCorner[] = ['nw', 'ne', 'sw', 'se']
  const cornerStyles: Record<CropCorner, string> = {
    nw: '-left-3 -top-3 cursor-nwse-resize',
    ne: '-right-3 -top-3 cursor-nesw-resize',
    sw: '-left-3 -bottom-3 cursor-nesw-resize',
    se: '-right-3 -bottom-3 cursor-nwse-resize',
  }

  return (
    <div
      ref={containerRef}
      className="relative mt-2 inline-block max-w-full select-none touch-none"
    >
      <img src={imageUrl} alt="الصفحة الملتقطة" className="max-h-80 w-auto rounded-xl" draggable={false} />
      <div
        role="presentation"
        onPointerDown={(event) => begin('move', event)}
        className="absolute cursor-move border-2 border-brand bg-brand/10"
        style={{
          left: `${crop.x * 100}%`,
          top: `${crop.y * 100}%`,
          width: `${crop.w * 100}%`,
          height: `${crop.h * 100}%`,
        }}
      >
        {corners.map((corner) => (
          <button
            key={corner}
            type="button"
            aria-label={`قص ${corner}`}
            onPointerDown={(event) => begin(corner, event)}
            className={`absolute h-6 w-6 rounded-md bg-brand shadow-v2-sm ${cornerStyles[corner]}`}
          />
        ))}
      </div>
    </div>
  )
}
