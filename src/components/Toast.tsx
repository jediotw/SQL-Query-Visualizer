import { AnimatePresence, motion } from 'framer-motion'
import { Info } from 'lucide-react'
import { useStudio } from '../store/studio'

export function Toast() {
  const toast = useStudio((s) => s.toast)
  const setToast = useStudio((s) => s.setToast)

  return (
    <AnimatePresence>
      {toast && (
        <motion.button
          type="button"
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.18 }}
          onClick={() => setToast(null)}
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-[70] flex max-w-sm items-start gap-2 rounded-xl border border-line-strong bg-ink-strong px-3 py-2.5 text-left text-[11px] text-panel shadow-float"
        >
          <Info size={13} className="mt-0.5 shrink-0 text-accent" />
          <span className="leading-4">{toast}</span>
        </motion.button>
      )}
    </AnimatePresence>
  )
}
