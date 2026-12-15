/** What Electron's window-open handler answers. */
export type OpenAnswer = { action: 'allow'; overrideBrowserWindowOptions: object } | { action: 'deny' }

interface Pending<W> {
  url: string
  options: object
  promise: Promise<W>
  resolve: (win: W) => void
  /** The open was asked of the host page. */
  asked: boolean
  /** Electron already let this request open its window. */
  allowed: boolean
}

/**
 * The windows the hidden host page opens for the main process (the TVs and the widget), so they
 * all live in the host's one process. The main process asks for a window by name; the host page
 * calls window.open; Electron asks whether to allow it (only a pending name with its exact url is
 * allowed, once, with the options the main process chose) and then hands over the new window.
 */
export function createOpenQueue<W>() {
  const pending = new Map<string, Pending<W>>()
  let open: ((url: string, name: string) => void) | null = null

  const ask = (name: string, entry: Pending<W>): void => {
    if (!open || entry.asked) return
    entry.asked = true
    open(entry.url, name)
  }

  return {
    /** A window with this name and page; the same promise while it is still pending. */
    request(name: string, url: string, options: object): Promise<W> {
      const existing = pending.get(name)
      if (existing) return existing.promise
      let resolve!: (win: W) => void
      const promise = new Promise<W>((r) => (resolve = r))
      const entry: Pending<W> = { url, options, promise, resolve, asked: false, allowed: false }
      pending.set(name, entry)
      ask(name, entry)
      return promise
    },

    /** The host page has loaded: it can open windows now (and the ones asked meanwhile). */
    ready(opener: (url: string, name: string) => void): void {
      open = opener
      for (const [name, entry] of pending) ask(name, entry)
    },

    handleOpen({ url, frameName }: { url: string; frameName: string }): OpenAnswer {
      const entry = pending.get(frameName)
      if (!entry || entry.url !== url || entry.allowed) return { action: 'deny' }
      entry.allowed = true
      return { action: 'allow', overrideBrowserWindowOptions: entry.options }
    },

    created(win: W, { url, frameName }: { url: string; frameName: string }): void {
      const entry = pending.get(frameName)
      if (!entry || entry.url !== url) return
      pending.delete(frameName)
      entry.resolve(win)
    },

    /** The host is gone (its process died): pending requests are dropped; it must be ready again. */
    reset(): void {
      pending.clear()
      open = null
    }
  }
}

export type OpenQueue<W> = ReturnType<typeof createOpenQueue<W>>
