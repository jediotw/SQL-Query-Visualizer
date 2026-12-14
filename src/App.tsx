import { useEffect } from 'react'
import { MotionConfig } from 'framer-motion'
import { useStudio } from './store/studio'
import LandingScreen from './components/LandingScreen'
import SetupScreen from './components/SetupScreen'
import { Studio } from './components/Studio'
import { Toast } from './components/Toast'
import { applyMonacoTheme, setupMonaco } from './monaco'

export default function App() {
  const appStage = useStudio((s) => s.appStage)
  const theme = useStudio((s) => s.theme)
  const isPlaying = useStudio((s) => s.isPlaying)
  const playbackSpeed = useStudio((s) => s.playbackSpeed)

  useEffect(() => {
    document.title =
      appStage === 'landing' || appStage === 'setup'
        ? 'SQL Query Visualizer – Understand SQL Execution Step by Step'
        : 'SQL Query Visualizer'
  }, [appStage])

  // Keep the document class and Monaco palette in sync with the store. The
  // class is toggled here (not only in CSS) so every token, including portals,
  // inherits the correct theme.
  useEffect(() => {
    const root = document.documentElement
    root.classList.toggle('dark', theme === 'dark')
    root.style.colorScheme = theme
    setupMonaco()
    applyMonacoTheme(theme)
  }, [theme])

  useEffect(() => {
    if (!isPlaying) return
    const delay = Math.round(900 / Math.max(0.25, playbackSpeed))
    const timer = window.setInterval(() => {
      const state = useStudio.getState()
      if (!state.isPlaying) return
      if (!state.trace || state.trace.stages.length === 0) {
        state.setPlaying(false)
        return
      }
      if (state.activeStageIndex >= state.trace.stages.length - 1) {
        state.setPlaying(false)
        return
      }
      state.nextStage()
    }, delay)
    return () => window.clearInterval(timer)
  }, [isPlaying, playbackSpeed])

  return (
    <MotionConfig reducedMotion="user">
      {appStage === 'landing' ? (
        <LandingScreen />
      ) : appStage === 'setup' ? (
        <SetupScreen />
      ) : (
        <Studio />
      )}
      <Toast />
    </MotionConfig>
  )
}
