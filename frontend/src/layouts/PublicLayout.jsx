import { useEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigationType } from 'react-router'
import SkipLink from '@/components/SkipLink'
import PublicHeader from '@/components/PublicHeader'
import PublicFooter from '@/components/PublicFooter'
import Container from '@/components/ui/Container'

export default function PublicLayout() {
  const location = useLocation()
  const navigationType = useNavigationType()
  const previousPath = useRef(location.pathname)
  const mainRef = useRef(null)
  const loadsResource = /^\/(services|providers|customer\/booking)(\/|$)/.test(location.pathname)

  useEffect(() => {
    if (previousPath.current === location.pathname) return
    previousPath.current = location.pathname

    if (navigationType !== 'POP') {
      window.scrollTo(0, 0)
    }
    mainRef.current?.focus({ preventScroll: true })
  }, [location.pathname, navigationType])

  return (
    <div className="flex min-h-screen min-h-dvh flex-col bg-canvas text-foreground">
      <SkipLink />
      <PublicHeader />
      <Container as="main" id="main-content" ref={mainRef} tabIndex={-1} className={'min-w-0 flex-1 py-10 sm:py-14' + (loadsResource ? ' min-h-[calc(100svh-4rem)] lg:min-h-[calc(100svh-5rem)]' : '')}>
        <Outlet />
      </Container>
      <PublicFooter />
    </div>
  )
}
