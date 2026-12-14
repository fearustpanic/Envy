/**
 * Envy design tokens (RGB channels defined in src/styles.css).
 * Semantic colors resolve through CSS variables defined in src/styles/tokens.css,
 * so one class (e.g. `bg-surface`) serves both Dark and Light mode.
 */
const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.js'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        // Raw brand palette
        obsidian: '#08090C',
        'charcoal-border': '#1F2128',
        'crisp-white': '#FFFFFF',
        'muted-slate': '#8E929B',
        'paper-cream': '#F5F1EE',
        'blush-gray': '#EDE6E3',
        'matte-black': '#141414',
        'spotify-green': '#1DB954',
        'aurora-teal': v('aurora-teal'),
        'aurora-cyan': v('aurora-cyan'),
        'aurora-violet': v('aurora-violet'),
        'aurora-magenta': v('aurora-magenta'),
        // Semantic, theme-aware
        primary: v('primary'),
        'on-primary': v('on-primary'),
        secondary: v('secondary'),
        'on-secondary': v('on-secondary'),
        background: v('background'),
        'on-background': v('on-background'),
        surface: v('surface'),
        'surface-container-low': v('surface-container-low'),
        'surface-container': v('surface-container'),
        'surface-container-high': v('surface-container-high'),
        'surface-container-highest': v('surface-container-highest'),
        'on-surface': v('on-surface'),
        'on-surface-variant': v('on-surface-variant'),
        outline: v('outline'),
        'outline-variant': v('outline-variant'),
      },
      borderRadius: {
        sm: '6px',
        DEFAULT: '12px',
        md: '16px',
        lg: '20px',
        xl: '24px',
        full: '9999px',
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '16px',
        'gutter-lg': '24px',
        'gutter-xl': '32px',
        section: '48px',
        'page-margin': '32px',
      },
      fontFamily: {
        display: ['"Plus Jakarta Sans"', 'sans-serif'],
        headline: ['"Plus Jakarta Sans"', 'sans-serif'],
        title: ['"Plus Jakarta Sans"', 'sans-serif'],
        body: ['"Plus Jakarta Sans"', 'sans-serif'],
        label: ['"Plus Jakarta Sans"', 'sans-serif'],
        mono: ['"Fira Code"', 'monospace'],
      },
      fontSize: {
        'display-lg': ['48px', { lineHeight: '54px', letterSpacing: '-1.2px', fontWeight: '700' }],
        'display-lg-mobile': ['32px', { lineHeight: '38px', letterSpacing: '-0.6px', fontWeight: '700' }],
        'headline-md': ['24px', { lineHeight: '30px', letterSpacing: '-0.4px', fontWeight: '600' }],
        'title-sm': ['15px', { lineHeight: '20px', letterSpacing: '-0.1px', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '21px', letterSpacing: '0px', fontWeight: '400' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.6px', fontWeight: '600' }],
        'mono-sm': ['11px', { lineHeight: '16px', letterSpacing: '0.4px', fontWeight: '400' }],
      },
      transitionDuration: {
        'state-change': '150ms',
        'carousel-shift': '400ms',
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
        'carousel-shift': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
