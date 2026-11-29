import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Says a sentence with Windows' own voices (Daniel for Portuguese, an English voice for English
 * words): a small PowerShell script asks Windows to read the SSML into a WAV file, kept in the
 * media folder (so the windows play it like any other sound) and reused the next time.
 */

/** The PowerShell side: SSML (base64, UTF-8) → WAV, with the OneCore voices (Windows 10/11). */
export const VOICE_SCRIPT = `param([string]$SsmlBase64, [string]$Out)
$ErrorActionPreference = 'Stop'
$ssml = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($SsmlBase64))
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.DataReader, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Await($op, [Type]$type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }
$synth = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$daniel = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices | Where-Object { $_.DisplayName -like '*Daniel*' } | Select-Object -First 1
if ($daniel) { $synth.Voice = $daniel }
$stream = Await ($synth.SynthesizeSsmlToStreamAsync($ssml)) ([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$reader = New-Object Windows.Storage.Streams.DataReader($stream.GetInputStreamAt(0))
$size = [uint32]$stream.Size
$null = Await ($reader.LoadAsync($size)) ([uint32])
$bytes = New-Object byte[] $size
$reader.ReadBytes($bytes)
[System.IO.File]::WriteAllBytes($Out, $bytes)
`

type Run = (scriptPath: string, ssmlBase64: string, outPath: string) => Promise<void>

/** Runs the script with PowerShell, hidden, waiting for it to finish. */
const runPowerShell: Run = (scriptPath, ssmlBase64, outPath) =>
  new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', scriptPath, '-SsmlBase64', ssmlBase64, '-Out', outPath],
      { windowsHide: true, timeout: 30_000 },
      (error) => (error ? reject(error) : resolve())
    )
  })

interface Options {
  mediaDir: string
  /** Where the PowerShell script is written. */
  scriptPath: string
  run?: Run
}

export interface Voice {
  /** The WAV file (in the media folder) saying this SSML, or null when Windows cannot say it. */
  speak(ssml: string): Promise<string | null>
}

export function createVoice({ mediaDir, scriptPath, run = runPowerShell }: Options): Voice {
  const pending = new Map<string, Promise<string | null>>()
  let queue: Promise<unknown> = Promise.resolve()

  return {
    speak(ssml) {
      const name = `voz-${createHash('sha1').update(ssml).digest('hex').slice(0, 16)}.wav`
      const out = join(mediaDir, name)
      if (existsSync(out)) return Promise.resolve(name)
      const already = pending.get(name)
      if (already) return already
      // One sentence at a time: Windows' speech engine is not meant to be driven in parallel.
      const job = queue.then(async () => {
        try {
          mkdirSync(mediaDir, { recursive: true })
          writeFileSync(scriptPath, VOICE_SCRIPT, 'utf8')
          await run(scriptPath, Buffer.from(ssml, 'utf8').toString('base64'), out)
          return existsSync(out) ? name : null
        } catch {
          return null
        } finally {
          pending.delete(name)
        }
      })
      queue = job
      pending.set(name, job)
      return job
    }
  }
}
