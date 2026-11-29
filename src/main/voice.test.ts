import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, vi } from 'vitest'
import { createVoice } from './voice'

function setup(fail = false) {
  const dir = mkdtempSync(join(tmpdir(), 'voz-'))
  const run = vi.fn(async (_script: string, ssmlBase64: string, out: string) => {
    if (fail) throw new Error('sem voz')
    writeFileSync(out, Buffer.from(ssmlBase64, 'base64'))
  })
  return { dir, run, voice: createVoice({ mediaDir: dir, scriptPath: join(dir, 'voz.ps1'), run }) }
}

test('a sentence becomes a WAV file in the media folder, named so the media protocol serves it', async () => {
  const { dir, run, voice } = setup()
  const name = await voice.speak('<speak>Olá</speak>')
  expect(name).toMatch(/^voz-[0-9a-f]{16}\.wav$/)
  expect(readFileSync(join(dir, name!), 'utf8')).toBe('<speak>Olá</speak>')
  expect(run).toHaveBeenCalledTimes(1)
})

test('the same sentence is made once and reused (also when asked twice at once)', async () => {
  const { run, voice } = setup()
  const [a, b] = await Promise.all([voice.speak('<speak>x</speak>'), voice.speak('<speak>x</speak>')])
  expect(a).toBe(b)
  await voice.speak('<speak>x</speak>')
  expect(run).toHaveBeenCalledTimes(1)
})

test('when Windows cannot speak it, nothing is said (no file, no error)', async () => {
  const { dir, voice } = setup(true)
  expect(await voice.speak('<speak>y</speak>')).toBeNull()
  expect(existsSync(join(dir, 'voz.ps1'))).toBe(true) // the script is in place for the next try
})
