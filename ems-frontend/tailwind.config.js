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
      },
      boxShadow: {
        brand: '0 4px 14px 0 rgba(220, 44, 43, 0.35)',
      },
    },
  },
  plugins: [],
};
