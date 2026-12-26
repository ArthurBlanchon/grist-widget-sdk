/** Runs the widget's code with the parts it imports, and renders it in Grist. */
import { Component, type ComponentType, type ReactNode } from "react"

import { defineGristWidget } from "grist-widget-sdk"
import { mountGristWidget, type GristWidgetEntry } from "grist-widget-sdk/app"

export type Parts = Readonly<Record<string, object>>
type Exports = Partial<GristWidgetEntry>

/** A part that says which names it has, for one it hasn't: `undefined` would fail further on, about something else. */
function strict(name: string, part: object): object {
  return new Proxy(part, {
    get(target, key) {
      const value: unknown = Reflect.get(target, key)
      // What the compiled imports ask first: a module's default export is then its "default".
      if (key === "__esModule") return true
      // What a promise asks of what it gives, for a part loaded with `import()`.
      if (value !== undefined || typeof key === "symbol" || key === "then") return value
      throw new Error(`"${name}" has no ${key === "default" ? "default export" : `"${key}"`}. It has: ${Object.keys(target).join(", ")}.`)
    },
  })
}

/** A script by its address, run once loaded. */
export function loadScript(src: string, integrity?: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script")
    if (integrity) Object.assign(script, { integrity, crossOrigin: "anonymous" })
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(src.startsWith("blob:") ? "The widget's code can't run: this browser refuses it." : `${src} didn't load.`))
    script.src = src
    document.head.append(script)
  })
}

/** What the code exports. It runs as a file of its own, which the page's policy allows, where `eval` isn't. */
export async function run(code: string, parts: Parts): Promise<Exports> {
  const exports: Exports = {}
  const own = Object.fromEntries(Object.entries(parts).map(([name, part]) => [name, strict(name, part)]))
  let failed: { error: unknown } | undefined
  Object.assign(window, {
    gristWidget(widget: (require: (name: string) => object, exports: Exports) => void) {
      try {
        widget((name) => own[name]!, exports)
      } catch (error) {
        failed = { error }
      }
    },
  })
  // What the browser alone refuses: the code hasn't run at all.
  const refused = ({ message, lineno }: ErrorEvent) => (failed ??= { error: new Error(`The widget's code has a mistake on line ${lineno}: ${message}`) })
  window.addEventListener("error", refused)
  // On one line, for the code's lines to keep their numbers.
  const file = URL.createObjectURL(new Blob([`gristWidget(function (require, exports) {${code}\n})\n//# sourceURL=widget.tsx`], { type: "text/javascript" }))
  await loadScript(file)
  window.removeEventListener("error", refused)
  URL.revokeObjectURL(file)
  if (failed) throw failed.error
  return exports
}

/** Why the widget stopped, in its page: here, whoever reads it is often who writes it. */
class Mistake extends Component<{ children: ReactNode }, { message?: string }> {
  state: { message?: string } = {}
  static getDerivedStateFromError(error: unknown) {
    return { message: error instanceof Error ? error.message : String(error) }
  }
  render() {
    if (this.state.message === undefined) return this.props.children
    return (
      <p role="alert" className="p-3 text-sm wrap-anywhere text-destructive">
        {this.state.message}
      </p>
    )
  }
}

export function render({ default: App, ...rest }: Exports): void {
  if (!App) throw new Error("The widget's code has no `export default function App()`.")
  const Widget: ComponentType = App
  const root = document.createElement("div")
  root.id = "root"
  document.body.append(root)
  mountGristWidget({
    widget: defineGristWidget({ requiredAccess: "full", cells: true }),
    ...rest,
    default: () => (
      <Mistake>
        <Widget />
      </Mistake>
    ),
  })
}
