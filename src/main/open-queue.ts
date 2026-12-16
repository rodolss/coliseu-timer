import { samePage } from './page-url'

/** How long a window may take to open before its request is dropped (and can be asked again). */
export const OPEN_TIMEOUT_MS = 20_000

/** What Electron's window-open handler answers. */
export type OpenAnswer = { action: 'allow'; overrideBrowserWindowOptions: object } | { action: 'deny' }

interface Pending<W> {
  url: string
  options: object
  promise: Promise<W>
  resolve: (win: W) => void
  reject: (error: Error) => void
  /** Cancels the deadline. */
  cancel: () => void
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
 * With a schedule, a request whose window has not come in OPEN_TIMEOUT_MS fails, so it is not stuck
 * for good (the caller asks again).
 */
export function createOpenQueue<W>({ schedule }: { schedule?: (fn: () => void, ms: number) => () => void } = {}) {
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
      let reject!: (error: Error) => void
      const promise = new Promise<W>((yes, no) => {
        resolve = yes
        reject = no
      })
      const entry: Pending<W> = { url, options, promise, resolve, reject, cancel: () => undefined, asked: false, allowed: false }
      pending.set(name, entry)
      if (schedule) {
        entry.cancel = schedule(() => {
          if (pending.get(name) !== entry) return
          pending.delete(name)
          entry.reject(new Error(`${name}: a janela não abriu em ${OPEN_TIMEOUT_MS / 1000} s`))
        }, OPEN_TIMEOUT_MS)
      }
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
      if (!entry || !samePage(entry.url, url) || entry.allowed) return { action: 'deny' }
      entry.allowed = true
      return { action: 'allow', overrideBrowserWindowOptions: entry.options }
    },

    /** A window was created; false if no pending request takes it (the caller closes it). */
    created(win: W, { url, frameName }: { url: string; frameName: string }): boolean {
      const entry = pending.get(frameName)
      if (!entry || !samePage(entry.url, url)) return false
      pending.delete(frameName)
      entry.cancel()
      entry.resolve(win)
      return true
    },

    /** The host is gone (its process died): pending requests are dropped; it must be ready again. */
    reset(): void {
      for (const entry of pending.values()) entry.cancel()
      pending.clear()
      open = null
    }
  }
}

export type OpenQueue<W> = ReturnType<typeof createOpenQueue<W>>
