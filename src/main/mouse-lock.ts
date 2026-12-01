import { execFile, spawn } from 'node:child_process'
import { writeFileSync } from 'node:fs'

/**
 * Keeps the mouse on the computer's own (main) screen, so it never wanders onto a TV. A small
 * PowerShell helper asks Windows to confine the cursor to the main screen and renews it twice a
 * second (other programs and screen changes can undo it). Windows does NOT free the mouse when
 * the helper is killed, so the helper frees it itself when this program is gone, and turning the
 * lock off frees it explicitly.
 */

/** The PowerShell side. Mode Lock: confine, renew, free when the program (ParentPid) is gone. Mode Release: free now. */
export const MOUSE_SCRIPT = `param([string]$Mode = 'Lock', [int]$ParentPid = 0)
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Mouse {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
  [DllImport("user32.dll")] public static extern bool ClipCursor(ref RECT r);
  [DllImport("user32.dll")] public static extern bool ClipCursor(IntPtr r);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
}
"@
[void][Mouse]::SetProcessDPIAware()
if ($Mode -eq 'Release') { [void][Mouse]::ClipCursor([IntPtr]::Zero); exit }
while ($true) {
  if ($ParentPid -gt 0 -and -not (Get-Process -Id $ParentPid -ErrorAction SilentlyContinue)) { break }
  $r = New-Object Mouse+RECT
  $r.Right = [Mouse]::GetSystemMetrics(0)
  $r.Bottom = [Mouse]::GetSystemMetrics(1)
  [void][Mouse]::ClipCursor([ref]$r)
  Start-Sleep -Milliseconds 500
}
[void][Mouse]::ClipCursor([IntPtr]::Zero)
`

interface Helper {
  kill(): void
}

const POWERSHELL = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File']

const startHelper = (scriptPath: string, parentPid: number): Helper => {
  const child = spawn('powershell.exe', [...POWERSHELL, scriptPath, '-Mode', 'Lock', '-ParentPid', String(parentPid)], { windowsHide: true, stdio: 'ignore' })
  child.on('error', () => {})
  return { kill: () => void child.kill() }
}

const releaseMouse = (scriptPath: string): void => {
  execFile('powershell.exe', [...POWERSHELL, scriptPath, '-Mode', 'Release'], { windowsHide: true, timeout: 15_000 }, () => {})
}

interface Options {
  /** Where the PowerShell script is written. */
  scriptPath: string
  /** This program's process id: the helper frees the mouse when it is gone. */
  parentPid: number
  startLock?: (scriptPath: string, parentPid: number) => Helper
  release?: (scriptPath: string) => void
}

export interface MouseLock {
  set(enabled: boolean): void
  /** Frees the mouse (the program is closing). */
  stop(): void
}

export function createMouseLock({ scriptPath, parentPid, startLock = startHelper, release = releaseMouse }: Options): MouseLock {
  let helper: Helper | null = null
  const set = (enabled: boolean): void => {
    if (enabled) {
      if (helper) return
      try {
        writeFileSync(scriptPath, MOUSE_SCRIPT, 'utf8')
        helper = startLock(scriptPath, parentPid)
      } catch (error) {
        console.error('Falha ao travar o mouse', error)
      }
      return
    }
    if (!helper) return
    helper.kill()
    helper = null
    release(scriptPath)
  }
  return { set, stop: () => set(false) }
}
