export default function Container({ as: Element = 'div', size = 'content', className = '', children, ...props }) {
  return (
    <Element {...props} className={['mx-auto w-full px-5 sm:px-8', size === 'reading' ? 'max-w-reading' : 'max-w-content', className].join(' ')}>
      {children}
    </Element>
  )
}
