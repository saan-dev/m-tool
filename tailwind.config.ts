import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './lib/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#0a0f14',
        panel: '#121a22',
        panelSoft: '#1a2531',
        strip: '#182431',
        focus: '#ff9f1c',
        accent: '#00c2a8',
        warning: '#ff6f59'
      },
      boxShadow: {
        panel: '0 10px 30px rgba(0, 0, 0, 0.3)'
      }
    }
  },
  plugins: []
};

export default config;
