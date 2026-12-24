export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        primary: 'var(--color-primary)',
        'primary-hover': 'var(--color-primary-hover)',
        secondary: 'var(--color-secondary)',
        'primary-light': 'var(--color-primary-light)',
        canvas: 'var(--color-canvas)',
        surface: 'var(--color-surface)',
        foreground: 'var(--color-foreground)',
        muted: 'var(--color-muted)',
        line: 'var(--color-line)',
        'control-border': 'var(--color-control-border)',
        'neutral-light': 'var(--color-neutral-light)',
        success: 'var(--color-success)',
        'success-light': 'var(--color-success-light)',
        warning: 'var(--color-warning)',
        'warning-light': 'var(--color-warning-light)',
        error: 'var(--color-error)',
        'error-hover': 'var(--color-error-hover)',
        'error-light': 'var(--color-error-light)',
        info: 'var(--color-info)',
        'info-light': 'var(--color-info-light)',
        focus: 'var(--color-focus)',
      },
      fontFamily: {
        sans: ['Inter Variable', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
      maxWidth: {
        content: 'var(--width-content)',
        reading: 'var(--width-reading)',
        dialog: 'var(--width-dialog)',
      },
      borderRadius: {
        control: 'var(--radius-control)',
        panel: 'var(--radius-panel)',
      },
      boxShadow: {
        subtle: 'var(--shadow-subtle)',
        dialog: 'var(--shadow-dialog)',
      },
      transitionDuration: {
        ui: 'var(--duration-ui)',
      },
      zIndex: {
        dropdown: 'var(--z-dropdown)',
        sticky: 'var(--z-sticky)',
        toast: 'var(--z-toast)',
      },
    },
  },
  plugins: [],
}
