/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f2f7f4',
          100: '#e1ede7',
          200: '#c5dcd2',
          300: '#9bc2b4',
          400: '#6ea492',
          500: '#4c8674',
          600: '#396b5d',
          700: '#2f554a',
          800: '#28453d',
          900: '#1a332c',
          950: '#0e1e1a',
        },
        forest: {
          light: '#234438',
          DEFAULT: '#162d24',
          dark: '#0e1f18',
        },
        neutral: {
          850: '#1a221e',
        },
        gold: {
          50: '#fbf9f1',
          100: '#f5f0dd',
          200: '#ebdfbe',
          300: '#dec698',
          400: '#d1ab73',
          500: '#c59355',
          600: '#b27d45',
          700: '#946138',
          800: '#794f32',
          900: '#63422c',
        },
        ivory: {
          DEFAULT: '#FAF8F5',
          muted: '#F4F0E8',
          border: '#E8E2D5',
        },
        surface: {
          DEFAULT: 'rgb(var(--surface) / <alpha-value>)',
          raised: 'rgb(var(--surface-raised) / <alpha-value>)',
          subtle: 'rgb(var(--surface-subtle) / <alpha-value>)',
          inverse: 'rgb(var(--surface-inverse) / <alpha-value>)',
        },
        border: {
          DEFAULT: 'rgb(var(--border) / <alpha-value>)',
          strong: 'rgb(var(--border-strong) / <alpha-value>)',
        },
        content: {
          DEFAULT: 'rgb(var(--text) / <alpha-value>)',
          muted: 'rgb(var(--text-muted) / <alpha-value>)',
          inverse: 'rgb(var(--text-inverse) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)',
          hover: 'rgb(var(--accent-hover) / <alpha-value>)',
          text: 'rgb(var(--accent-text) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      }
    },
  },
  plugins: [],
}

