/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        brand: "#25D366",
        ink: "#111827",
        muted: "#6B7280",
        surface: "#F8F9FB",
        border: "#E5E7EB"
      },
      fontFamily: {
        inter: ["Inter_400Regular"]
      }
    }
  }
};
