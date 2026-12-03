/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'ui-monospace', 'monospace'],
      },
      colors: {
        obsidian: '#0f172a',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'amber-beacon': 'amberBeacon 1.8s ease-in-out infinite',
        'chaos-pulse': 'chaosPulse 2.4s ease-in-out infinite',
        'fade-in-up': 'fadeInUp 0.28s cubic-bezier(0.16, 1, 0.3, 1) forwards',
      },
      keyframes: {
        amberBeacon: {
          '0%, 100%': {
            boxShadow: '0 0 0 0 rgba(245, 158, 11, 0.45), 0 0 22px rgba(245, 158, 11, 0.25)',
          },
          '50%': {
            boxShadow: '0 0 0 6px rgba(245, 158, 11, 0), 0 0 32px rgba(245, 158, 11, 0.45)',
          },
        },
        chaosPulse: {
          '0%, 100%': {
            boxShadow: '0 0 18px rgba(239, 68, 68, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
          },
          '50%': {
            boxShadow: '0 0 30px rgba(239, 68, 68, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
          },
        },
        fadeInUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};
