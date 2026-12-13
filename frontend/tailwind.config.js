export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        ink: { DEFAULT: '#15131c', soft: '#6b6878' },
        night: { DEFAULT: '#0e0d13', raised: '#18171f', line: '#2a2833' },
        glint: { DEFAULT: '#3d5afe', deep: '#2a3fd0', glow: '#ffb020' },
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'system-ui', 'sans-serif'],
        sans: ['"Instrument Sans"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
