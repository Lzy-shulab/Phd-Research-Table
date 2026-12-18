import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useRef, type ReactNode, type RefObject } from 'react'
import { Button } from './button'

// shadcn-style composition; Radix owns focus trapping, Escape, and focus restoration.
export function Dialog({
  open,
  onOpenChange,
  title,
  description,
  initialFocus,
  onExited,
  className,
  children
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  initialFocus?: RefObject<HTMLElement | null>
  onExited?: () => void
  className?: string
  children: ReactNode
}) {
  const origin = useRef(document.activeElement)
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="dialog-overlay" />
        <DialogPrimitive.Content {...(!description ? { 'aria-describedby': undefined } : {})} className={`dialog-content ${className ?? ''}`} onOpenAutoFocus={event => {
          origin.current = document.activeElement
          if (initialFocus?.current) {
            event.preventDefault()
            initialFocus.current.focus({ preventScroll: true })
          }
        }} onCloseAutoFocus={(event) => {
          if (!open) onExited?.()
          const element = origin.current
          const next = document.querySelector('[role="dialog"][data-state="open"]')
          if (next && (!element || !next.contains(element))) { event.preventDefault(); return }
          if (element instanceof HTMLElement && element.isConnected && !element.closest('[inert]')) {
            event.preventDefault()
            element.focus({ preventScroll: true })
          }
        }}>
          <DialogPrimitive.Title className="dialog-title">{title}</DialogPrimitive.Title>
          {description && <DialogPrimitive.Description className="dialog-description">
            {description}
          </DialogPrimitive.Description>}
          <DialogPrimitive.Close asChild>
            <Button variant="ghost" className="icon-button dialog-close" aria-label="关闭对话框">
              <X size={17} />
            </Button>
          </DialogPrimitive.Close>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
export function ConfirmDialog({
  open,
  title,
  description,
  busy,
  onClose,
  onConfirm
}: {
  open: boolean
  title: string
  description: string
  busy?: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!value && !busy) onClose()
      }}
      title={title}
      description={description}
    >
      <div className="dialog-actions">
        <Button autoFocus onClick={onClose} disabled={busy}>
          取消
        </Button>
        <Button variant="danger" onClick={onConfirm} disabled={busy}>
          {busy ? '正在删除…' : '删除'}
        </Button>
      </div>
    </Dialog>
  )
}
