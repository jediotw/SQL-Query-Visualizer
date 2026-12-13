import { AnimatePresence, motion } from 'framer-motion'
import { Moon, Sun } from 'lucide-react'
import { useStudio } from '../store/studio'
import { Tooltip, cn } from './ui'

export function ThemeToggle({ className, withLabel = false }: { className?: string; withLabel?: boolean }) {
  const theme = useStudio((s) => s.theme)
  const toggleTheme = useStudio((s) => s.toggleTheme)
  const dark = theme === 'dark'

  return (
    <Tooltip label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
      <button
        type="button"
        role="switch"
        aria-checked={dark}
        aria-label="Dark theme"
        onClick={toggleTheme}
        className={cn(
          'focus-ring inline-flex h-8 items-center justify-center gap-1.5 rounded-lg text-muted transition-colors hover:bg-panel-2 hover:text-ink-strong',
          withLabel ? 'px-2.5' : 'w-8',
          className,
        )}
      >
        <span className="relative flex h-4 w-4 items-center justify-center" aria-hidden>
          <AnimatePresence initial={false} mode="wait">
            <motion.span
              key={dark ? 'moon' : 'sun'}
              initial={{ opacity: 0, rotate: -30, scale: 0.8 }}
              animate={{ opacity: 1, rotate: 0, scale: 1 }}
              exit={{ opacity: 0, rotate: 30, scale: 0.8 }}
              transition={{ duration: 0.16 }}
              className="absolute inset-0 flex items-center justify-center"
            >
              {dark ? <Moon size={15} /> : <Sun size={15} />}
            </motion.span>
          </AnimatePresence>
        </span>
        {withLabel && <span className="text-[11px] font-medium">{dark ? 'Dark' : 'Light'}</span>}
      </button>
    </Tooltip>
  )
}
