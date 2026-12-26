/** The widget's code, from the page to Grist: compiled, given the parts it imports, and rendered. */
import { compileCode, compileStyle } from "./compile"
import { partsFor } from "./parts"
import { loadScript, render, run } from "./run"
import style from "./style.css?inline"

function addStyle(css: string): void {
  const element = document.createElement("style")
  element.textContent = css
  document.head.append(element)
}

export async function start(pluginApi: { src: string; integrity: string }): Promise<void> {
  const source = document.querySelector('script[type="text/grist-widget"]')?.textContent
  if (!source) throw new Error('The page has no <script type="text/grist-widget">, where the widget\'s code goes.')
  addStyle(style)
  const code = compileCode(source)
  // The page may bring Grist's own; the kit's is the one a built widget ships.
  const grist = "grist" in window ? null : loadScript(pluginApi.src, pluginApi.integrity)
  const [parts, classes] = await Promise.all([partsFor(code), compileStyle(source, style), grist])
  addStyle(classes)
  render(await run(code, parts))
}
