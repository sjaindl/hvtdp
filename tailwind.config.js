/** @type {import('tailwindcss').Config} */
module.exports = {
  // Dark mode follows the `dark` class on <html> (ThemeService, header toggle).
  darkMode: 'class',
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      // Design system (design/hvtdp-current.pen): pink, the old club navy, white and neutral grays.
      colors: {
        navy: {
          50: '#eef0ff',
          100: '#d6daff',
          700: '#1f2fb8',
          900: '#000080',
          950: '#00004d',
        },
        // Dark mode ("Redesign / <Page> Dark" frames)
        dark: {
          'bg-top': '#070a24',
          'bg-bottom': '#1a0a24',
          surface: '#141a3f',
          'surface-2': '#222a5c',
          'pink-tint': '#3a1534',
          border: 'rgb(255 255 255 / 0.1)',
          text: '#f1f2ff',
          'text-2': '#dfe2f7',
          muted: '#b4b9dc',
          subtle: '#8f95c2',
        },
      },
      fontFamily: {
        sans: ['Inter', 'Roboto', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      maxWidth: {
        page: '80rem',
        prose: '45rem',
      },
    },
  },
  plugins: [],
};
