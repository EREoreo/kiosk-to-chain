/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      boxShadow: { pix: '0 0 0 3px #5a3b28, 0 6px 0 0 #5a3b28' },
      fontFamily: {
        pixel: ['"Press Start 2P"', 'ui-monospace', 'monospace'],
        mono: ['"PT Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      colors: {
        ink: '#f6ead2',
        panel: '#fffaf0',
        panel2: '#f3e2c2',
        line: '#c9a274',
        cream: '#3b2a20',
        muted: '#8a6d55',
        gold: '#e0802e',
        good: '#4f9a3a',
        bad: '#cf4a3c',
        auto: '#e07b2c',
        sky: '#3a86c2',
        violet: '#8a5fb0',
      },
    },
  },
  plugins: [],
};
