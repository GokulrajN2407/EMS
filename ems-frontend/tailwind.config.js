/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: '#DC2C2B',
        primary: {
          DEFAULT: '#DC2C2B',
          dark: '#B91C1C',
          50: '#FEF2F2',
          100: '#FEE2E2',
          200: '#FECACA',
          500: '#EF4444',
          600: '#DC2C2B',
          700: '#B91C1C',
          800: '#991B1B',
          900: '#7F1D1D',
        },
      },
      boxShadow: {
        brand: '0 4px 14px 0 rgba(220, 44, 43, 0.35)',
      },
    },
  },
  plugins: [],
};
