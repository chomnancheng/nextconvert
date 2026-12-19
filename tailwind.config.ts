import type { Config } from "tailwindcss";

/**
 * Theme colours are hex CSS variables. Tailwind 3 can't apply opacity modifiers (`bg-primary/10`)
 * to plain `var()` colours, so wrap them in color-mix with Tailwind's `<alpha-value>` placeholder.
 */
const v = (name: string) => `color-mix(in srgb, var(--${name}) calc(<alpha-value> * 100%), transparent)`;

const config: Config = {
  darkMode: ["class"],
  content: [
    "./app/renderer/**/*.{ts,tsx}",
    "./app/renderer/index.html",
  ],
  theme: {
    extend: {
      colors: {
        border: v("border"),
        input: v("input"),
        ring: v("ring"),
        background: v("background"),
        foreground: v("foreground"),
        primary: {
          DEFAULT: v("primary"),
          foreground: v("primary-foreground"),
        },
        secondary: {
          DEFAULT: v("secondary"),
          foreground: v("secondary-foreground"),
        },
        destructive: {
          DEFAULT: v("destructive"),
          foreground: v("destructive-foreground"),
        },
        muted: {
          DEFAULT: v("muted"),
          foreground: v("muted-foreground"),
        },
        accent: {
          DEFAULT: v("accent"),
          foreground: v("accent-foreground"),
        },
        popover: {
          DEFAULT: v("popover"),
          foreground: v("popover-foreground"),
        },
        card: {
          DEFAULT: v("card"),
          foreground: v("card-foreground"),
        },
        chrome: v("chrome"),
        sidebar: v("sidebar"),
        success: v("success"),
      },
      boxShadow: {
        xs: "0 1px 2px 0 hsl(var(--shadow-color) / 0.05)",
        sm: "0 1px 2px 0 hsl(var(--shadow-color) / 0.06), 0 1px 3px 0 hsl(var(--shadow-color) / 0.08)",
        md: "0 4px 12px -2px hsl(var(--shadow-color) / 0.10), 0 2px 4px -2px hsl(var(--shadow-color) / 0.06)",
        lg: "0 12px 32px -8px hsl(var(--shadow-color) / 0.18), 0 4px 8px -4px hsl(var(--shadow-color) / 0.08)",
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [],
};

export default config;
