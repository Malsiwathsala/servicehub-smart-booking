import { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router'
import PublicHeader from '@/components/PublicHeader'
import PublicFooter from '@/components/PublicFooter'
import Container from '@/components/ui/Container'

export default function PublicLayout() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const previousKey = useRef(location.key)
  const mainRef = useRef(null)

  useEffect(() => {
    if (previousKey.current === location.key) return
    previousKey.current = location.key

    if (navigationType !== 'POP') {
      window.scrollTo(0, 0)
    }
    mainRef.current?.focus({ preventScroll: true })
  }, [location.key, navigationType])

  return (
    <div className="flex min-h-screen min-h-dvh flex-col bg-canvas text-foreground">
      <PublicHeader />
      <Container as="main" ref={mainRef} tabIndex={-1} className="flex-1 py-10 sm:py-14">
        <Outlet />
      </Container>
      <PublicFooter />
    </div>
  )
}
