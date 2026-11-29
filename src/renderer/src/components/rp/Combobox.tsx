import { useEffect, useRef, useState, type ReactNode } from 'react'
import { CheckIcon, ChevronDownIcon } from './icons'
import type { ComboboxOption } from './types'

interface ComboboxProps {
  value: string
  options: ComboboxOption[]
  onChange: (value: string) => void
  placeholder?: string
  prefix?: string
  ariaLabel?: string
  disabled?: boolean
  className?: string
  placement?: 'top' | 'bottom'
  iconOnly?: boolean
  triggerIcon?: ReactNode
}

function Combobox({
  value,
  options,
  onChange,
  placeholder,
  prefix,
  ariaLabel,
  disabled = false,
  className,
  placement = 'bottom',
  iconOnly = false,
  triggerIcon
}: ComboboxProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handlePointer = (event: MouseEvent): void => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  const groups: string[] = []
  const grouped = new Map<string, ComboboxOption[]>()
  for (const option of options) {
    const key = option.group ?? ''
    const list = grouped.get(key)
    if (list) {
      list.push(option)
    } else {
      grouped.set(key, [option])
      groups.push(key)
    }
  }

  const selected = options.find((option) => option.value === value)
  const classes = [
    'cx-combo',
    open ? 'is-open' : '',
    disabled ? 'is-disabled' : '',
    iconOnly ? 'cx-combo--icon-only' : '',
    className ?? ''
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={classes} ref={rootRef}>
      <button
        type="button"
        className="cx-combo-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        title={selected?.label ?? ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        {iconOnly && selected ? (
          <span className="cx-combo-icon">{selected.icon}</span>
        ) : (
          <>
            {triggerIcon && <span className="cx-combo-trigger-icon">{triggerIcon}</span>}
            {prefix && <span className="cx-combo-prefix">{prefix}</span>}
            <span className={`cx-combo-value${selected ? '' : ' is-placeholder'}`}>
              {selected ? selected.label : placeholder}
            </span>
          </>
        )}
        <ChevronDownIcon size={13} />
      </button>

      {open && (
        <div className={`cx-combo-popup cx-combo-popup--${placement}`} role="listbox">
          {groups.map((group) => (
            <div className="cx-combo-group" key={group || '__default__'}>
              {group && <div className="cx-combo-group-label">{group}</div>}
              {(grouped.get(group) ?? []).map((option) => (
                <button
                  type="button"
                  key={option.value}
                  role="option"
                  aria-selected={option.value === value}
                  aria-label={option.label}
                  title={option.label}
                  className={`cx-combo-option${option.value === value ? ' is-selected' : ''}`}
                  onClick={() => {
                    onChange(option.value)
                    setOpen(false)
                  }}
                >
                  {option.icon && <span className="cx-combo-option-icon">{option.icon}</span>}
                  <span className="cx-combo-option-label">{option.label}</span>
                  {option.hint && <span className="cx-combo-option-hint">{option.hint}</span>}
                  {option.value === value && <CheckIcon size={12} />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default Combobox
