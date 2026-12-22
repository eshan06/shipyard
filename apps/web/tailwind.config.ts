import type { Config } from "tailwindcss";
import plugin from "tailwindcss/plugin";

/** A theme color backed by an RGB-triple CSS variable from `globals.css`. */
const token = (name: string): string => `rgb(var(--${name}) / <alpha-value>)`;

/**
 * Tailwind configuration for the Shipyard dashboard.
 *
 * Colors, type sizes, and radii are replaced rather than extended, so the
 * design system is the only thing you can reach for: no stock grays, no
 * rounded cards. Token meanings are documented in `src/app/globals.css`.
 */
const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    colors: {
      transparent: "transparent",
      current: "currentColor",
      ground: token("ground"),
      surface: token("surface"),
      water: token("water"),
      ink: token("ink"),
      mid: token("mid"),
      line: token("line"),
      hull: token("hull"),
      oxide: token("oxide"),
      signal: token("signal"),
      pitch: token("pitch"),
    },
    borderRadius: { none: "0" },
    fontSize: {
      xs: ["12px", "16px"],
      sm: ["13px", "18px"],
      base: ["14px", "20px"],
      md: ["16px", "22px"],
      lg: ["18px", "24px"],
      xl: ["26px", "32px"],
    },
    fontFamily: {
      sans: ["var(--font-archivo)", "Helvetica Neue", "Arial", "sans-serif"],
      mono: ["var(--font-chivo-mono)", "ui-monospace", "Menlo", "monospace"],
    },
    extend: {
      maxWidth: { page: "1680px" },
    },
  },
  plugins: [
    // Touch screens get larger targets. A variant rather than a screen, because
    // a raw screen would switch off Tailwind's `max-*` variants.
    plugin(({ addVariant }) => {
      addVariant("coarse", "@media (pointer: coarse)");
    }),
  ],
};

export default config;
