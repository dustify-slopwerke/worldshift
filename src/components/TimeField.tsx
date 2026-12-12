import { useEffect, useState } from 'react'
import { formatMinutes, parseTime } from '../lib/time'

type Props = {
  value: string
  onChange: (value: string) => void
  label: string
  compact?: boolean
  ariaLabel: string
}

function parseLooseTime(input: string): number | null {
  const trimmed = input.trim().replace('.', ':').replace(/\s/g, '')
  const direct = parseTime(trimmed)
  if (direct !== null) return direct

  const short = /^(\d{1,2}):(\d{2})$/.exec(trimmed)
  if (short) {
    const hour = Number(short[1])
    const minute = Number(short[2])
    if (hour <= 23 && minute <= 59) return hour * 60 + minute
  }

  const compact = /^(\d{1,2})(\d{2})$/.exec(trimmed)
  if (compact) {
    const hour = Number(compact[1])
    const minute = Number(compact[2])
    if (hour <= 23 && minute <= 59) return hour * 60 + minute
  }

  if (/^\d{1,2}$/.test(trimmed)) {
    const hour = Number(trimmed)
    if (hour <= 23) return hour * 60
  }

  return null
}

export function TimeField({
  value,
  onChange,
  label,
  compact = false,
  ariaLabel,
}: Props) {
  const [draft, setDraft] = useState(value)
  const [invalid, setInvalid] = useState(false)

  useEffect(() => {
    setDraft(value)
    setInvalid(false)
  }, [value])

  const commit = () => {
    const minutes = parseLooseTime(draft)
    if (minutes === null) {
      setDraft(value)
      setInvalid(true)
      window.setTimeout(() => setInvalid(false), 900)
      return
    }
    const next = formatMinutes(minutes)
    setDraft(next)
    setInvalid(false)
    onChange(next)
  }

  const nudge = (direction: 1 | -1) => {
    const current = parseLooseTime(draft) ?? parseLooseTime(value) ?? 0
    const next = formatMinutes(current + direction * 15)
    setDraft(next)
    setInvalid(false)
    onChange(next)
  }

  return (
    <label className={`time-control${compact ? ' time-control--compact' : ''}`}>
      <span>{label}</span>
      <input
        className={`time-input${compact ? ' time-input--compact' : ''}${
          invalid ? ' is-invalid' : ''
        }`}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        maxLength={5}
        pattern="[0-9]{2}:[0-9]{2}"
        value={draft}
        aria-label={ariaLabel}
        aria-invalid={invalid}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setDraft(event.target.value.replace(/[^\d:]/g, '').slice(0, 5))
          setInvalid(false)
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.currentTarget.blur()
          } else if (event.key === 'Escape') {
            setDraft(value)
            setInvalid(false)
            event.currentTarget.blur()
          } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            nudge(1)
          } else if (event.key === 'ArrowDown') {
            event.preventDefault()
            nudge(-1)
          }
        }}
      />
    </label>
  )
}
