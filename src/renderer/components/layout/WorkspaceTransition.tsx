import { forwardRef, type ReactNode } from 'react'
import { motion, useIsPresent } from 'motion/react'
import { arrivalEase, departureEase } from '../../lib/motion'

// Exiting content is inert while the new workspace is already available.
export const WorkspaceTransition = forwardRef<HTMLDivElement, { children: ReactNode; reduced: boolean; direction: number }>(function WorkspaceTransition({ children, reduced, direction }, ref) {
  const present = useIsPresent()
  return <motion.div ref={ref} className="workspace-stage" inert={!present} aria-hidden={!present || undefined}
    initial={{ opacity: reduced ? 1 : 0, x: reduced ? 0 : 17 * direction, y: reduced || direction ? 0 : 7 }}
    animate={{ opacity: 1, x: 0, y: 0 }}
    exit="leaving" variants={{ leaving: (way: number) => ({
      opacity: 0, x: reduced ? 0 : -6 * way, y: reduced || way ? 0 : -3,
      transition: { duration: reduced ? 0 : .09, ease: departureEase }
    }) }}
    transition={reduced ? { duration: 0 } : {
      duration: .265, ease: [.24,.76,.23,1],
      opacity: { delay: .04, duration: .19, ease: arrivalEase }
    }}>
    {children}
  </motion.div>
})
