/**
 * The theme pasted for the document's widgets: text from anywhere, which ends
 * in the page's styles and in the document.
 */
import { expect, it } from "vitest"

import { readTheme, themeIn, themeText } from "../../src/app/pasted-theme"

it("takes shadcn's theme, in the forms its sites give", () => {
  const theme = readTheme(`
    @import "tailwindcss";
    @layer base {
      :root { --radius: 0.5rem; --adjust-contrast: on; --primary: 262.1 83.3% 57.8%; --background: #fff; --font-sans: "Plus Jakarta Sans", Inter; --shadow-sm: 0 1px 2px #000; }
      /* .dark { --primary: red } */
      .dark { --primary: oklch(0.606 0.25 292.717); --border: oklch(1 0 0 / 10%); }
    }
    @theme inline { --color-primary: var(--primary); --chart-1: #000 }`)
  expect(theme).toEqual({
    light: { "--radius": "0.5rem", "--adjust-contrast": "on", "--primary": "hsl(262.1 83.3% 57.8%)", "--background": "#fff", "--font-sans": '"Plus Jakarta Sans", Inter, sans-serif' },
    dark: { "--primary": "oklch(0.606 0.25 292.717)", "--border": "oklch(1 0 0 / 10%)" },
  })
  expect(themeIn(theme, "dark")).toMatchObject({ "--radius": "0.5rem", "--adjust-contrast": "on", "--primary": "oklch(0.606 0.25 292.717)" })
  // The document keeps what was read of it, which reads the same.
  expect(readTheme(themeText(theme))).toEqual(theme)
})

it("lets nothing through that isn't a colour, a size or the name of a font, nor a variable that isn't shadcn's", () => {
  const values = [
    "url(https://evil.example/x)", "URL( 'https://evil.example/x' )", "\\75rl(https://evil.example/x)", "image-set('https://evil.example/x' 1x)", "src(\"https://evil.example/x\")",
    "red url(//evil.example)", "#fff, url(//evil.example)", "rgb(0 0 0) url(//evil.example)", "rgb(var(--x))", "rgb(url(//evil.example))", "var(--x, url(//evil.example))", "attr(data-x)", "env(x)",
    "expression(alert(1))", "#fff !important", "rgb(0 0 0", "https://evil.example/font.woff2", "initial", "<style>",
  ]
  const names = ["--primary", "--background", "--radius", "--font-sans", "--adjust-contrast"]
  const passed = (text: string) => {
    const { light, dark } = readTheme(text)
    return { ...light, ...dark }
  }
  for (const value of values) {
    for (const name of names) {
      // A word on its own reads as a font's name, which is all it can then be.
      if (name === "--font-sans" && value === "initial") continue
      expect(passed(`:root { ${name}: ${value}; } .dark { ${name}: ${value} }`), `${name}: ${value}`).toEqual({})
    }
  }
  expect(passed(`:root { background: #fff; --spacing: 1px; --warning: #fff; --__proto__: #fff; --color-primary: #fff; -primary: #fff; content: "x" }`)).toEqual({})
  expect(passed(`:root { --primary: #fff} body{display:none; } .dark { --radius: 1px;} </style><script>`)).toEqual({ "--primary": "#fff", "--radius": "1px" })
  expect(passed(`@import url(https://evil.example/x.css); @font-face { src: url(https://evil.example/f) } body { --primary: #fff } :root body { --primary: #fff } *{--primary:#fff}`)).toEqual({})
})
