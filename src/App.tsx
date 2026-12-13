import { useEffect } from 'react'
import { useStudio } from './store/studio'
import SetupScreen from './components/SetupScreen'
import { Studio } from './components/Studio'
import { Toast } from './components/Toast'

export default function App() {
  const appStage = useStudio((s) => s.appStage)
  const isPlaying = useStudio((s) => s.isPlaying)
  const playbackSpeed = useStudio((s) => s.playbackSpeed)

  useEffect(() => {
    document.title =
      appStage === 'setup' ? 'SQL Visual Learning Studio' : 'Query Studio · SQL Visual Learning Studio'
  }, [appStage])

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
    <>
      {appStage === 'setup' ? <SetupScreen /> : <Studio />}
      <Toast />
    </>
  )
}
