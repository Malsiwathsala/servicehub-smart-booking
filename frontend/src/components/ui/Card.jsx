export default function Card({ header, footer, children, className = '', ...props }) {
  return (
    <div {...props} className={['rounded-panel border border-line bg-surface shadow-subtle', className].join(' ')}>
      {header != null && <div className="border-b border-line px-5 py-4 sm:px-6">{header}</div>}
      {children != null && <div className="p-5 sm:p-6">{children}</div>}
      {footer != null && <div className="border-t border-line px-5 py-4 sm:px-6">{footer}</div>}
    </div>
  )
}
