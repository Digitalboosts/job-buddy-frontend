// Theme colors are CSS variables (hex values that change with the theme). Wrapping them in
// color-mix lets opacity modifiers like `bg-primary/10` work; a plain var() gets no CSS at all.
const themeColor = (name) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  darkMode: 'class',
  theme: {
    container: { center: true, padding: '1rem' },
    extend: {
      colors: {
        background: themeColor('background'),
        foreground: themeColor('foreground'),
        primary: {
          DEFAULT: themeColor('primary'),
          foreground: themeColor('primary-foreground'),
        },
        secondary: {
          DEFAULT: themeColor('secondary'),
          foreground: themeColor('secondary-foreground'),
        },
        accent: {
          DEFAULT: themeColor('accent'),
          foreground: themeColor('accent-foreground'),
        },
        muted: {
          DEFAULT: themeColor('muted'),
          foreground: themeColor('muted-foreground'),
        },
        card: {
          DEFAULT: themeColor('card'),
          foreground: themeColor('card-foreground'),
        },
        border: themeColor('border'),
        input: themeColor('input'),
        ring: themeColor('ring'),
        success: themeColor('success'),
        warning: themeColor('warning'),
        danger: themeColor('danger'),
        info: themeColor('info'),
      },
      borderRadius: {
        DEFAULT: 'var(--radius)',
        sm: 'calc(var(--radius) - 2px)',
        lg: 'calc(var(--radius) + 2px)',
        xl: 'calc(var(--radius) + 4px)',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'sans-serif'],
        mono: ['var(--font-geist-mono)', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        '2xs': ['0.625rem', { lineHeight: '0.875rem' }],
      },
    },
  },
  plugins: [require('@tailwindcss/typography')],
};