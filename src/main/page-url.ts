/** The query of an address, in a fixed order. */
function query(url: URL): string {
  const params = new URLSearchParams(url.search)
  params.sort()
  return params.toString()
}

/**
 * Whether two addresses are the same page of the app. Chromium writes file addresses its own way
 * (the drive letter in capitals, its own escaping), so a file page is compared by its decoded path,
 * ignoring case as Windows does, and its query; any other address (the dev server) must match.
 */
export function samePage(a: string, b: string): boolean {
  try {
    const x = new URL(a)
    const y = new URL(b)
    if (x.protocol !== y.protocol || x.host !== y.host || query(x) !== query(y) || x.hash !== y.hash) return false
    if (x.protocol !== 'file:') return x.pathname === y.pathname
    return decodeURIComponent(x.pathname).toLowerCase() === decodeURIComponent(y.pathname).toLowerCase()
  } catch {
    return false
  }
}
