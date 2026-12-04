/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#07080D', graphite: '#10121B',
        violet: { DEFAULT: '#8B5CFF', soft: '#A98BFF' },
        cyan: { DEFAULT: '#22D3EE', soft: '#7DE9F8' },
        silver: '#C8CEDC', mute: '#7D84A3',
      },
      fontFamily: { sans: ['Inter', '-apple-system', 'SF Pro Display', 'Segoe UI', 'Roboto', 'sans-serif'] },
    },
  },
  plugins: [],
}
