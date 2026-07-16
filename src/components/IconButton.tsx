import type { ButtonHTMLAttributes, ReactNode } from 'react'

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
  label: string
  tooltip?: string
  children: ReactNode
}

export function IconButton({
  active = false,
  children,
  className = '',
  label,
  tooltip,
  ...buttonProps
}: IconButtonProps) {
  return (
    <button
      aria-label={label}
      aria-pressed={active || undefined}
      className={`icon-button ${active ? 'is-active' : ''} ${className}`.trim()}
      title={tooltip ?? label}
      type="button"
      {...buttonProps}
    >
      {children}
    </button>
  )
}
