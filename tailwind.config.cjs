/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Outfit', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#f5f7fa',
          100: '#e9eef5',
          200: '#d3deeb',
          300: '#b4c5db',
          400: '#809cbf',
          500: '#526f99',
          600: '#345880',
          700: '#1d3f67',
          800: '#123052',
          900: '#0c2342',
          950: '#07172e',
        },
        gold: {
          50: '#fbf8ef',
          100: '#f6f0dc',
          200: '#eadbb0',
          300: '#dac272',
          400: '#c9a64d',
          500: '#b58b30',
          600: '#9a7425',
          700: '#7c5c1e',
          800: '#604717',
          900: '#453310',
        },
        violet: {
          50: '#f5f7fa',
          100: '#e9eef5',
          200: '#d3deeb',
          300: '#b4c5db',
          400: '#809cbf',
          500: '#526f99',
          600: '#345880',
          700: '#1d3f67',
          800: '#123052',
          900: '#0c2342',
          950: '#07172e',
        },
        slate: {
          850: '#1e293b',
          900: '#0f172a',
          950: '#020617',
        },
      },
      letterSpacing: {
        tightest: '-0.03em',
        tighter: '-0.02em',
        tight: '-0.01em',
      },
      borderRadius: {
        '2xl': '1.25rem',
        '3xl': '1.5rem',
        '4xl': '2rem',
        'full': '9999px',
      },
      boxShadow: {
        glass: '0 8px 32px rgba(15, 23, 42, 0.08), 0 2px 8px rgba(15, 23, 42, 0.04)',
        'glass-lg': '0 16px 48px rgba(12, 35, 66, 0.12), 0 4px 16px rgba(15, 23, 42, 0.06)',
        premium: '0 4px 24px rgba(12, 35, 66, 0.15)',
        gold: '0 4px 24px rgba(181, 139, 48, 0.2)',
        royal: '0 0 40px rgba(12, 35, 66, 0.35)',
      },
      animation: {
        'wave': 'wave-animation 3s ease-in-out infinite',
        'fadeIn': 'fadeIn 0.2s ease-out',
        'slideUp': 'slideUp 0.3s ease-out',
        'slideInRight': 'slideInRight 0.3s ease-out',
        'pulse-glow': 'pulse-glow 2s ease-in-out infinite',
        'countUp': 'countUp 1s ease-out forwards',
      },
      keyframes: {
        'wave-animation': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(20px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(20px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'pulse-glow': {
          '0%, 100%': { boxShadow: '0 0 15px rgba(181, 139, 48, 0.3)' },
          '50%': { boxShadow: '0 0 25px rgba(181, 139, 48, 0.6)' },
        },
        countUp: {
          '0%': { transform: 'translateY(10px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
      },
      backdropBlur: {
        xs: '2px',
      },
    },
    plugins: [
      require('@tailwindcss/forms'),
      require('@tailwindcss/container-queries'),
    ],
  },
}
