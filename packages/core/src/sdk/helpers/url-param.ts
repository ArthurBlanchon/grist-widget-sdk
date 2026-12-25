/** @internal A parameter Grist adds to the widget's address: the last one wins over one the widget's own URL carries. */
export function gristUrlParam(name: string): string | undefined {
  if (typeof location === "undefined") return undefined
  return new URLSearchParams(location.search).getAll(name).pop()
}
