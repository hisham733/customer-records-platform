import { useEffect, useId, useState } from 'react'

import { listBlocks } from '../lib/customers'
import { useMediaQuery } from '../lib/useMediaQuery'
import { inputClass } from './ui/Field'

interface Props {
  value: string
  onChange: (value: string) => void
  placeholder: string
  ariaLabel: string
}

export default function BlockCombobox({ value, onChange, placeholder, ariaLabel }: Props) {
  const listId = useId()
  const isPhone = useMediaQuery('(max-width: 639px)')
  const [options, setOptions] = useState<string[]>([])

  useEffect(() => {
    let active = true
    listBlocks()
      .then((blocks) => {
        if (active) setOptions(blocks)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  if (isPhone) {
    const hasExtraValue = value !== '' && !options.includes(value)
    return (
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-label={ariaLabel}
        className={inputClass}
      >
        <option value="">كل البلوكات</option>
        {hasExtraValue ? <option value={value}>{value}</option> : null}
        {options.map((block) => (
          <option key={block} value={block}>
            {block}
          </option>
        ))}
      </select>
    )
  }

  return (
    <>
      <input
        list={listId}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={inputClass}
        autoComplete="off"
      />
      <datalist id={listId}>
        {options.map((block) => (
          <option key={block} value={block} />
        ))}
      </datalist>
    </>
  )
}
