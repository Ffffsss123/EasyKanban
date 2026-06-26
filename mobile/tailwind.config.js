/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        background: '#F8FAFC', // Slate-50
        card: '#FFFFFF',       // White
        foreground: '#0F172A', // Slate-900
        'muted-foreground': '#64748B', // Slate-500
        border: '#E2E8F0',     // Slate-200
        primary: '#2563EB',    // Blue-600
        'primary-foreground': '#FFFFFF',
        secondary: '#475569',  // Slate-600
        'secondary-foreground': '#FFFFFF',
        destructive: '#EF4444',// Red-500
        'destructive-foreground': '#FFFFFF',
        muted: '#F1F5F9',      // Slate-100
        success: '#10B981',    // Emerald-500
        warning: '#F59E0B',    // Amber-500
      },
      fontFamily: {
        sans: ['Spline Sans', 'Avenir Next', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        card: '0 8px 24px rgba(15, 23, 42, 0.08)',
      },
    },
  },
  plugins: [],
};
