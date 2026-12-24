import { useRef, useState } from 'react'
import { reviewRequest } from './reviewApi'

export default function useReviewWrite(userId, source, onRecord) {
  const lock = useRef(false)
  const unresolved = useRef(false)
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [message, setMessage] = useState(null)

  async function reconcile() {
    try {
      const record = await reviewRequest('get', source, userId, { signal: AbortSignal.timeout(15000) })
      onRecord(record)
      unresolved.current = false
      setBlocked(false)
      setMessage(['warning', 'The latest review was retrieved. Check its current state before making another change.'])
    } catch {
      setMessage(['error', 'The current review could not be checked. Refresh its status before making another change.'])
    }
  }

  async function execute(action) {
    if (lock.current || (action && unresolved.current)) return
    lock.current = true
    setBusy(true)
    setMessage(null)
    try {
      if (!action) {
        await reconcile()
        return
      }
      const record = await reviewRequest(action.method, action.path, userId, { body: action.body, signal: AbortSignal.timeout(15000) })
      action.result(record)
      setMessage(['success', action.message])
    } catch (error) {
      if (!error.status || [401, 409].includes(error.status) || error.status >= 500) {
        unresolved.current = true
        setBlocked(true)
        await reconcile()
      } else {
        setMessage(['error', error.status === 400 ? 'Check the rating and review text and try again.' : 'This change is unavailable to your account.'])
      }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return { run: execute, retry: () => execute(null), busy, blocked, message }
}
