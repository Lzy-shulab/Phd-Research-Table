import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/utils'
export function Button({
  className,
  variant = 'default',
  tone,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger'
  tone?: 'sage' | 'blue' | 'apricot' | 'lilac' | 'rose' | 'neutral'
}) {
  return (
    <button type="button" className={cn('button', `button-${variant}`, className)} data-ui-tone={tone} {...props} />
  )
}
