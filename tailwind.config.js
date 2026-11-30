/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        saffron: {
          50: '#fff8f0',
          100: '#ffe8cc',
          200: '#ffd08a',
          300: '#ffb347',
          400: '#ff9500',
          500: '#e07800',
          600: '#c25e00',
          700: '#a04700',
          800: '#7a3300',
          900: '#562200',
        },
        india: {
          green: '#138808',
          orange: '#FF9933',
          blue: '#000080',
        }
      },
      animation: {
        'pulse-mic': 'pulse-mic 1.5s ease-in-out infinite',
        'wave': 'wave 1s ease-in-out infinite',
        'fade-in': 'fade-in 0.3s ease-in-out',
        'slide-up': 'slide-up 0.3s ease-out',
      },
      keyframes: {
        'pulse-mic': {
          '0%, 100%': { transform: 'scale(1)', boxShadow: '0 0 0 0 rgba(239,68,68,0.4)' },
          '50%': { transform: 'scale(1.05)', boxShadow: '0 0 0 20px rgba(239,68,68,0)' },
        },
        'wave': {
          '0%, 100%': { transform: 'scaleY(0.3)' },
          '50%': { transform: 'scaleY(1)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'slide-up': {
          '0%': { transform: 'translateY(20px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
      fontFamily: {
        hindi: ['Noto Sans Devanagari', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
