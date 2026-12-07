import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { createPeekGuard, hwndOf } from './peek-guard'

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'peek-'))
  const run = vi.fn((_script: string, _handles: string[]) => {})
  let flush: (() => void) | null = null
  const guard = createPeekGuard({
    scriptPath: join(dir, 'peek.ps1'),
    run,
    defer: (fn) => {
      flush = fn
    }
  })
  return { dir, run, guard, flush: () => flush?.() }
}

const handle64 = (n: bigint): Buffer => {
  const b = Buffer.alloc(8)
  b.writeBigUInt64LE(n)
  return b
}

test('a TV window is kept out of Windows Peek: the helper marks its handle as excluded from peek', () => {
  const { dir, run, guard, flush } = setup()
  guard.exclude(handle64(1180298n))
  flush()
  expect(run).toHaveBeenCalledWith(join(dir, 'peek.ps1'), ['1180298'])
  const script = readFileSync(join(dir, 'peek.ps1'), 'utf8')
  // DWMWA_EXCLUDED_FROM_PEEK is attribute 12.
  expect(script).toContain('DwmSetWindowAttribute')
  expect(script).toMatch(/\b12\b/)
})

test('windows made at the same time go to one helper run', () => {
  const { run, guard, flush } = setup()
  guard.exclude(handle64(11n))
  guard.exclude(handle64(22n))
  flush()
  expect(run).toHaveBeenCalledTimes(1)
  expect(run).toHaveBeenCalledWith(expect.any(String), ['11', '22'])
  flush()
  expect(run).toHaveBeenCalledTimes(1)
})

test('window handles are read from 64-bit and 32-bit Electron buffers', () => {
  expect(hwndOf(handle64(0x1234_5678_9an))).toBe(String(0x1234_5678_9a))
  const b32 = Buffer.alloc(4)
  b32.writeUInt32LE(987654)
  expect(hwndOf(b32)).toBe('987654')
})
