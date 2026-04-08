import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "rgb(var(--bg-primary-rgb) / <alpha-value>)",
        foreground: "rgb(var(--text-primary-rgb) / <alpha-value>)",
        card: "rgb(var(--card-bg-rgb) / <alpha-value>)",
        border: "rgb(var(--card-border-rgb) / <alpha-value>)",
        primary: "rgb(var(--brand-primary-rgb) / <alpha-value>)",
        muted: "rgb(var(--bg-secondary-rgb) / <alpha-value>)",
        "muted-foreground": "rgb(var(--text-muted-rgb) / <alpha-value>)",
        "text-secondary": "rgb(var(--text-secondary-rgb) / <alpha-value>)",
        "card-hover": "rgb(var(--card-hover-rgb) / <alpha-value>)",
        "brand-accent": "rgb(var(--brand-accent-rgb) / <alpha-value>)",
        "table-head": "rgb(var(--table-head-rgb) / <alpha-value>)",
        "row-hover": "rgb(var(--row-hover-rgb) / <alpha-value>)",
        "signal-new": "rgb(var(--signal-new-rgb) / <alpha-value>)",
        "signal-up": "rgb(var(--signal-up-rgb) / <alpha-value>)",
        "signal-down": "rgb(var(--signal-down-rgb) / <alpha-value>)",
        "signal-exit": "rgb(var(--signal-exit-rgb) / <alpha-value>)"
      },
      borderRadius: {
        xl: "1rem",
        "2xl": "1.5rem"
      }
    }
  },
  plugins: []
};

export default config;
