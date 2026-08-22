import type { Config } from 'tailwindcss';

/**
 * Every value here was sampled from the Figma exports in /Figma.
 * See docs/DESIGN-SPEC.md for where each one came from.
 */
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: '#00A63E', // login button, compose border
          tint: '#E5F6EC', // google button, active nav pill
          chip: '#E6F7ED', // recipient chips
          done: '#40BC6E', // send-later "Done"
          hover: '#009036',
        },
        surface: '#F4F7F5', // inputs, search bar, user chip
        'surface-alt': '#F5F5F5', // compose "From" pill
        canvas: '#FAFAFA', // compose body area
        hairline: '#ECEDF0', // login divider rule
        'hairline-soft': '#F5F6F8', // login card border
        divider: '#F6F7F8', // mail-list row divider
        ink: '#1C1C1C', // primary text
        'ink-strong': '#101828', // active nav label
        muted: '#A6ADB9', // preview text, CORE label
        'muted-2': '#697280', // "Sent" chip text
        'muted-3': '#8A8A8A', // user chip email
        slate: '#4A5565', // nav icons
        warn: {
          bg: '#FFEDD4', // scheduled time chip
          fg: '#D14C1A',
        },
        'chip-neutral': '#F3F4F6', // "Sent" status chip
      },
      spacing: {
        // Measured sidebar geometry
        sidebar: '293px',
        'sidebar-inner': '271px',
      },
      height: {
        row: '64px', // mail list row
        nav: '41px', // sidebar nav item
        chip: '29px', // status chip
        search: '43px', // search field
        field: '64px', // login input
        'btn-lg': '55px', // login button
        'btn-google': '54px',
        compose: '40px', // sidebar compose button
      },
      borderRadius: {
        card: '12px',
        field: '10px',
        pill: '999px',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      fontSize: {
        // Sizes read off the exports
        '11': ['11px', { lineHeight: '14px' }],
        '12': ['12px', { lineHeight: '16px' }],
        '13': ['13px', { lineHeight: '18px' }],
        '15': ['15px', { lineHeight: '22px' }],
        '17': ['17px', { lineHeight: '24px' }],
        '22': ['22px', { lineHeight: '30px' }],
        '40': ['40px', { lineHeight: '48px' }],
      },
      boxShadow: {
        popover: '0 8px 28px rgba(16,24,40,0.12), 0 2px 6px rgba(16,24,40,0.06)',
        toast: '0 10px 30px rgba(16,24,40,0.16)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'toast-in': {
          from: { opacity: '0', transform: 'translateY(12px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 140ms ease-out',
        'toast-in': 'toast-in 180ms cubic-bezier(0.16,1,0.3,1)',
        shimmer: 'shimmer 1.6s infinite',
      },
    },
  },
  plugins: [],
};

export default config;
