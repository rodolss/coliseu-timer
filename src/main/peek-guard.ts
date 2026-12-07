import { execFile } from 'node:child_process'
import { writeFileSync } from 'node:fs'

/**
 * Keeps the TV windows out of Windows "Peek": hovering a thumbnail on the taskbar (or the corner
 * that shows the desktop) makes every other window see-through, the TVs included, so the timers
 * vanished from the TVs while the organizer used the computer. Windows lets a window opt out
 * (DWMWA_EXCLUDED_FROM_PEEK); Electron has no option for it, so a small PowerShell helper sets it.
 */

/** The PowerShell side: marks each window handle (comma separated) as excluded from Peek. */
export const PEEK_SCRIPT = `param([string]$Handles = '')
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Peek {
  [DllImport("dwmapi.dll")] public static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);
}
"@
# 12 = DWMWA_EXCLUDED_FROM_PEEK
foreach ($h in $Handles.Split(',')) {
  if ($h) { $on = 1; [void][Peek]::DwmSetWindowAttribute([IntPtr][Int64]$h, 12, [ref]$on, 4) }
}
`

const runHelper = (scriptPath: string, handles: string[]): void => {
  execFile(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-Handles', handles.join(',')],
    { windowsHide: true, timeout: 30_000 },
    () => {}
  )
}

/** The window handle (HWND) inside Electron's getNativeWindowHandle() buffer, as a decimal string. */
export function hwndOf(handle: Buffer): string {
  return handle.length >= 8 ? handle.readBigUInt64LE(0).toString() : String(handle.readUInt32LE(0))
}

interface Options {
  /** Where the PowerShell script is written. */
  scriptPath: string
  run?: (scriptPath: string, handles: string[]) => void
  /** Runs fn a moment later, so windows made together share one helper run. */
  defer?: (fn: () => void) => void
}

export interface PeekGuard {
  /** Keeps this window (its getNativeWindowHandle()) visible while Windows peeks at another one. */
  exclude(handle: Buffer): void
}

export function createPeekGuard({ scriptPath, run = runHelper, defer = (fn) => void setTimeout(fn, 0) }: Options): PeekGuard {
  let pending: string[] = []
  let written = false
  const flush = (): void => {
    const handles = pending
    pending = []
    if (!handles.length) return
    try {
      if (!written) writeFileSync(scriptPath, PEEK_SCRIPT, 'utf8')
      written = true
      run(scriptPath, handles)
    } catch (error) {
      console.error('Falha ao proteger as TVs do Peek do Windows', error)
    }
  }
  return {
    exclude(handle) {
      if (!pending.length) defer(flush)
      pending.push(hwndOf(handle))
    }
  }
}
