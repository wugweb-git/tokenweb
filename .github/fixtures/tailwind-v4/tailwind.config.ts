// An ES-module config that still calls require() for a plugin that is not installed.
import type { Config } from "tailwindcss";
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "2rem" },
    extend: { borderRadius: { lg: "var(--radius-lg)" } },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
