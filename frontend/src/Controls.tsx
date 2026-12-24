import { useEffect, useRef, type ReactNode } from 'react'
import { motion, useDragControls, useReducedMotion, type HTMLMotionProps } from 'motion/react'
import { X } from 'lucide-react'
import { spring } from './useCamera'

export function Button({ title, ...props }: HTMLMotionProps<'button'>) {
  const reduced = useReducedMotion()
  return <motion.button type="button" title={title} aria-label={title} transition={spring}
    whileTap={reduced ? undefined : { scale: .954 }} {...props} />
}

export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const reduced = useReducedMotion()
  const drag = useDragControls()
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  const hidden = { opacity: 0, y: reduced ? 0 : '65%' }
  return <motion.dialog ref={dialog} aria-label={title} className="sheet-shell"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .16 }}
    onCancel={e => { e.preventDefault(); close() }}
    onClick={e => { if (e.target === e.currentTarget) close() }}>
    <motion.div className="sheet" initial={hidden} animate={{ opacity: 1, y: 0 }} exit={hidden}
      transition={spring} drag="y" dragControls={drag} dragListener={false}
      dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: .04, bottom: .75 }} dragMomentum={false}
      onDragEnd={(_, info) => { if (info.offset.y > 90 || info.velocity.y > 650) close() }}>
      <div className="sheet-head" onPointerDown={e => drag.start(e)}>
        <h2>{title}</h2>
        <Button className="icon" title="关闭" onClick={close}><X /></Button>
      </div>
      <div className="sheet-body">{children}</div>
    </motion.div>
  </motion.dialog>
}
