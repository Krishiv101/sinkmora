/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        abyss: '#061526',
        hull: '#0c2440',
        plate: '#12304f',
        rivet: '#1d4466',
        sonar: '#6fd3df',
        brass: '#d6a85c',
        foam: '#e6eff2',
        mist: '#9db4c4',
        coral: '#ef8a76',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque Variable"', 'system-ui', 'sans-serif'],
        sans: ['"IBM Plex Sans"', 'system-ui', 'sans-serif'],
        gauge: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      borderRadius: { plate: '6px' },
    },
  },
  plugins: [],
};
