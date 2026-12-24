import { useEffect, useState } from 'react'

export default function useDiscoveryResource(key, load) {
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ key: null, attempt: -1, status: 'loading' })
  useEffect(() => {
    if (key == null) return
    const controller = new AbortController()
    // Defer the request until the Strict Mode effect replay has completed.
    Promise.resolve().then(async () => {
      if (controller.signal.aborted) return
      try {
        const data = await load(key, controller.signal)
        if (!controller.signal.aborted) setState({ key, attempt, status: 'success', data })
      } catch (error) {
        if (!controller.signal.aborted) setState({ key, attempt, status: 'error', error })
      }
    })
    return () => controller.abort()
  }, [key, attempt, load])
  const current = key == null ? { status: 'idle' } : state.key === key && state.attempt === attempt ? state : { status: 'loading' }
  return { ...current, retry: () => setAttempt(previous => previous + 1) }
}
