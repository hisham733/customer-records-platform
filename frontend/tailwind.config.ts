/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        cream: {
          50: '#FBF6EC',
          100: '#F7F1E6',
          200: '#EFE6D6',
          300: '#E7DCCB',
          400: '#D8C7B0',
        },
        ink: {
          400: '#8A97A6',
          500: '#6B7A8C',
          600: '#4A5A6C',
          700: '#2E3F52',
          800: '#1B2C3F',
          900: '#0B1B2B',
        },
        night: {
          700: '#25343F',
          800: '#152530',
          900: '#0F1B24',
          950: '#0A1218',
        },
        brand: {
          DEFAULT: 'rgb(var(--brand-accent) / <alpha-value>)',
          contrast: 'rgb(var(--brand-accent-contrast) / <alpha-value>)',
        },
        v2: {
          page: 'rgb(var(--v2-page) / <alpha-value>)',
          card: 'rgb(var(--v2-card) / <alpha-value>)',
          muted: 'rgb(var(--v2-muted) / <alpha-value>)',
          line: 'rgb(var(--v2-line) / <alpha-value>)',
          ink: 'rgb(var(--v2-ink) / <alpha-value>)',
          'ink-2': 'rgb(var(--v2-ink-2) / <alpha-value>)',
          'ink-3': 'rgb(var(--v2-ink-3) / <alpha-value>)',
          navy: 'rgb(var(--v2-navy) / <alpha-value>)',
          'navy-2': 'rgb(var(--v2-navy-2) / <alpha-value>)',
          'on-navy': 'rgb(var(--v2-on-navy) / <alpha-value>)',
          action: 'rgb(var(--brand-accent) / <alpha-value>)',
          'action-hover': 'rgb(var(--brand-accent) / <alpha-value>)',
          'on-action': 'rgb(var(--brand-accent-contrast) / <alpha-value>)',
          green: 'rgb(var(--v2-green) / <alpha-value>)',
          'green-soft': 'rgb(var(--v2-green-soft) / <alpha-value>)',
          brass: 'rgb(var(--v2-brass) / <alpha-value>)',
          danger: 'rgb(var(--v2-danger) / <alpha-value>)',
          warning: 'rgb(var(--v2-warning) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['IBM Plex Sans Arabic', 'system-ui', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
        serif: ['Amiri', 'Georgia', 'Iowan Old Style', 'Palatino Linotype', 'Times New Roman', 'serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      boxShadow: {
        warm: '0 18px 40px -24px rgba(43, 38, 34, 0.45)',
        'v2-sm': '0 1px 2px rgba(11, 27, 43, 0.06)',
        'v2-md': '0 10px 28px -14px rgba(11, 27, 43, 0.22)',
        'v2-lg': '0 28px 70px -30px rgba(11, 27, 43, 0.32)',
      },
      borderRadius: {
        '4xl': '2rem',
      },
      transitionTimingFunction: {
        v2: 'var(--v2-ease)',
      },
      keyframes: {
        'v2-fade-up': {
          '0%': { opacity: '0', transform: 'translateY(6px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'v2-fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'v2-slide-up': {
          '0%': { opacity: '0', transform: 'translateY(14px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'v2-toast-in': {
          '0%': { opacity: '0', transform: 'translateY(10px) scale(0.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'v2-shake': {
          '0%, 100%': { transform: 'translateX(0)' },
          '20%': { transform: 'translateX(-3px)' },
          '40%': { transform: 'translateX(3px)' },
          '60%': { transform: 'translateX(-2px)' },
          '80%': { transform: 'translateX(2px)' },
        },
        'v2-shimmer': {
          '0%': { backgroundPosition: '200% 0' },
          '100%': { backgroundPosition: '-200% 0' },
        },
        'v2-draw': {
          '0%': { strokeDashoffset: '100' },
          '100%': { strokeDashoffset: '0' },
        },
        'v2-pop': {
          '0%': { transform: 'scale(0.96)' },
          '60%': { transform: 'scale(1.02)' },
          '100%': { transform: 'scale(1)' },
        },
      },
      animation: {
        'v2-fade-up': 'v2-fade-up 180ms var(--v2-ease) both',
        'v2-fade-in': 'v2-fade-in 160ms var(--v2-ease) both',
        'v2-slide-up': 'v2-slide-up 280ms var(--v2-ease) both',
        'v2-toast-in': 'v2-toast-in 200ms var(--v2-ease) both',
        'v2-shake': 'v2-shake 240ms var(--v2-ease) both',
        'v2-shimmer': 'v2-shimmer 1.2s linear infinite',
        'v2-draw': 'v2-draw 500ms var(--v2-ease) both',
        'v2-pop': 'v2-pop 160ms var(--v2-ease) both',
      },
    },
  },
  plugins: [],
}
