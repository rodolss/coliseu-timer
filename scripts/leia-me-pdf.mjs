// Turns LEIA-ME.md into LEIA-ME.pdf (attached to every GitHub Release, next to the installer), so the
// store gets the install guide right where it downloads the program. Run with `npm run leia-me`.
// It uses Electron itself to print the page to PDF: no other tool needed.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { app, BrowserWindow } from 'electron'
import { marked } from 'marked'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const markdown = readFileSync(join(root, 'LEIA-ME.md'), 'utf8')
const logo = readFileSync(join(root, 'src/renderer/public/coliseutcg-logo.png')).toString('base64')

const html = `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>LEIA-ME · ColiseuTCG Timer</title>
<style>
  @page { size: A4; margin: 16mm 16mm 18mm; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1b1b1b; font-size: 10.5pt; line-height: 1.5; }
  header { display: flex; align-items: center; gap: 14px; padding-bottom: 10px; border-bottom: 3px solid #e10613; margin-bottom: 6px; }
  header img { height: 54px; }
  h1 { font-size: 19pt; margin: 0; }
  h2 { font-size: 13pt; margin: 18px 0 6px; padding: 4px 10px; background: #f3f3f3; border-left: 4px solid #e10613; break-after: avoid; }
  hr { display: none; }
  a { color: #b1050f; word-break: break-all; }
  code { background: #f1f1f1; padding: 1px 4px; border-radius: 3px; }
  blockquote { margin: 8px 0; padding: 6px 12px; background: #fff6e0; border-left: 4px solid #f0a500; }
  blockquote p { margin: 0; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0; font-size: 9.5pt; break-inside: auto; }
  th, td { border: 1px solid #d4d4d4; padding: 5px 7px; text-align: left; vertical-align: top; }
  th { background: #f3f3f3; }
  tr { break-inside: avoid; }
  li { margin: 2px 0; }
</style></head>
<body>
<header><img src="data:image/png;base64,${logo}" alt=""><div><strong>ColiseuTCG Timer</strong><br>Guia de instalação para a loja</div></header>
${marked.parse(markdown)}
</body></html>`

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false })
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`)
  const pdf = await win.webContents.printToPDF({ pageSize: 'A4', printBackground: true, preferCSSPageSize: true })
  writeFileSync(join(root, 'LEIA-ME.pdf'), pdf)
  console.log(`LEIA-ME.pdf gerado (${Math.round(pdf.length / 1024)} KB)`)
  app.quit()
})
