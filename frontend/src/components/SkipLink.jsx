export default function SkipLink() {
  function skip(event) {
    const main = document.getElementById('main-content')
    if (!main) return
    event.preventDefault()
    main.focus()
    main.scrollIntoView({ block: 'start' })
  }

  return (
    <a href="#main-content" tabIndex={0} onClick={skip} className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-control focus:bg-surface focus:px-4 focus:py-3 focus:font-semibold focus:text-primary">
      Skip to main content
    </a>
  )
}
