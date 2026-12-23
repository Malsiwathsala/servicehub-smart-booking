import { useEffect, useId, useRef, useState } from 'react'
import { useLocation } from 'react-router'
import { Menu, X } from 'lucide-react'
import BrandLink from '@/components/BrandLink'
import NavigationLink from '@/components/NavigationLink'
import { Button, Container, Divider } from '@/components/ui'

function PublicLinks({ onClick }) {
  return (
    <>
      <NavigationLink to="/" end onClick={onClick}>Home</NavigationLink>
      <NavigationLink to="/services" onClick={onClick}>Services</NavigationLink>
      {import.meta.env.DEV && (
        <NavigationLink to="/design-system" onClick={onClick}>UI preview</NavigationLink>
      )}
    </>
  )
}

function AccountLinks({ onClick }) {
  return (
    <>
      <NavigationLink to="/login" variant="outline" onClick={onClick}>Log in</NavigationLink>
      <NavigationLink to="/register" variant="primary" onClick={onClick}>Get started</NavigationLink>
    </>
  )
}

export default function PublicHeader() {
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const menuId = useId()
  const toggleRef = useRef(null)
  const desktopRef = useRef(null)
  const mobileRef = useRef(null)

  useEffect(() => {
    setOpen(false)
  }, [location.key])

  useEffect(() => {
    const breakpoint = window.matchMedia('(min-width: 768px)')

    function handleResize(event) {
      const focused = document.activeElement
      if (event.matches) {
        setOpen(false)
        if (focused === toggleRef.current || mobileRef.current?.contains(focused)) {
          const activeLink = desktopRef.current?.querySelector('a[aria-current="page"]')
          const target = activeLink || desktopRef.current?.querySelector('a')
          target?.focus()
        }
      } else if (desktopRef.current?.contains(focused)) {
        toggleRef.current?.focus()
      }
    }

    breakpoint.addEventListener('change', handleResize)
    return () => breakpoint.removeEventListener('change', handleResize)
  }, [])

  function closeMenu() {
    setOpen(false)
  }

  function handleEscape(event) {
    if (open && event.key === 'Escape') {
      event.preventDefault()
      closeMenu()
      toggleRef.current?.focus()
    }
  }

  function handleBlur(event) {
    if (open && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
      closeMenu()
    }
  }

  return (
    <header
      className="public-header sticky top-0 z-sticky border-b border-line bg-surface"
      onKeyDown={handleEscape}
      onBlur={handleBlur}
    >
      <Container className="flex min-h-16 items-center justify-between gap-4 md:min-h-20 md:gap-6">
        <BrandLink />
        <nav
          ref={desktopRef}
          aria-label="Public navigation"
          className="hidden flex-1 items-center gap-4 md:flex"
        >
          <div className="flex flex-1 items-center justify-center gap-1">
            <PublicLinks />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <AccountLinks />
          </div>
        </nav>
        <div className="md:hidden">
          <Button
            ref={toggleRef}
            variant="ghost"
            aria-label={open ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={open}
            aria-controls={menuId}
            onClick={() => setOpen((previous) => !previous)}
          >
            {open ? <X aria-hidden="true" className="h-6 w-6" /> : <Menu aria-hidden="true" className="h-6 w-6" />}
          </Button>
        </div>
      </Container>

      <nav
        id={menuId}
        ref={mobileRef}
        aria-label="Mobile navigation"
        hidden={!open}
        className="max-h-[calc(100dvh-4rem)] overflow-y-auto border-t border-line md:hidden"
      >
        <Container className="space-y-3 py-4">
          <div className="grid gap-1">
            <PublicLinks onClick={closeMenu} />
          </div>
          <Divider />
          <div className="grid gap-2">
            <AccountLinks onClick={closeMenu} />
          </div>
        </Container>
      </nav>
    </header>
  )
}
