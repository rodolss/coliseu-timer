import { useState } from 'react'
import { Dialog } from '../components/Dialog'

interface Step {
  text: string
  /** An address or setting name to type, with a copy button. */
  copy?: string
}

interface Browser {
  name: string
  steps: Step[]
}

/**
 * Browsers stop drawing a window another window covers (and tabs they consider idle), so the
 * live window freezes on the TV. Each browser has a setting to keep it running; this walks the
 * operator through it, once.
 */
const BROWSERS: Browser[] = [
  {
    name: 'Microsoft Edge',
    steps: [
      { text: 'Abra uma nova aba, cole este endereço e tecle Enter:', copy: 'edge://flags/#calculate-native-win-occlusion' },
      { text: 'Em “Calculate window occlusion on Windows”, mude a opção para Disabled.' },
      { text: 'Clique em Restart (Reiniciar), no canto de baixo, para o Edge abrir de novo. Ele recupera as abas.' },
      { text: 'Abra Configurações → Sistema e desempenho → Otimizar desempenho e desligue “Modo de eficiência” e “Salvar recursos com abas em suspensão”.' }
    ]
  },
  {
    name: 'Google Chrome',
    steps: [
      { text: 'Abra uma nova aba, cole este endereço e tecle Enter:', copy: 'chrome://flags/#calculate-native-win-occlusion' },
      { text: 'Em “Calculate window occlusion on Windows”, mude a opção para Disabled.' },
      { text: 'Clique em Relaunch (Reiniciar), no canto de baixo, para o Chrome abrir de novo. Ele recupera as abas.' },
      { text: 'Abra Configurações → Desempenho e desligue “Economia de memória” e “Economia de energia”.' }
    ]
  },
  {
    name: 'Mozilla Firefox',
    steps: [
      { text: 'Abra uma nova aba, cole este endereço, tecle Enter e clique em “Aceitar o risco e continuar”:', copy: 'about:config' },
      { text: 'Na busca da página, cole este nome:', copy: 'widget.windows.window_occlusion_tracking.enabled' },
      { text: 'Dê dois cliques na linha para o valor virar false.' },
      { text: 'Feche o Firefox e abra de novo. Não precisa de mais nada.' }
    ]
  }
]

export function BrowserSetupDialog({ onClose }: { onClose: () => void }) {
  const [index, setIndex] = useState(0)
  const [copied, setCopied] = useState<string | null>(null)
  const browser = BROWSERS[index]!

  const copy = (text: string) => {
    void navigator.clipboard
      ?.writeText(text)
      .then(() => setCopied(text))
      .catch(() => {})
  }

  return (
    <Dialog
      title="Configurar Navegador"
      kicker="Mostrar na TV"
      onClose={onClose}
      wide
      actions={
        <button type="button" className="btn" onClick={onClose}>
          Fechar
        </button>
      }
    >
      <p className="dialog__hint">
        Quando outra janela fica por cima do navegador, ele para de desenhar a página: animações e vídeos (como o YouTube) congelam na TV.
        Faça este ajuste <strong>uma vez só</strong> no navegador que você compartilha.
      </p>
      <div className="segmented" role="tablist" aria-label="Navegador">
        {BROWSERS.map((b, i) => (
          <button key={b.name} type="button" role="tab" aria-selected={i === index} aria-checked={i === index} onClick={() => setIndex(i)}>
            {b.name}
          </button>
        ))}
      </div>
      <ol className="browser-steps">
        {browser.steps.map((step) => (
          <li key={step.text}>
            {step.text}
            {step.copy && (
              <span className="browser-steps__copy">
                <code>{step.copy}</code>
                <button type="button" className="btn btn--sm" onClick={() => copy(step.copy!)}>
                  {copied === step.copy ? 'Copiado' : 'Copiar'}
                </button>
              </span>
            )}
          </li>
        ))}
      </ol>
      <p className="dialog__hint">
        Depois disso, o navegador pode ficar atrás de outras janelas, mas <strong>não pode ficar minimizado</strong>: minimizado, a TV
        congela do mesmo jeito.
      </p>
    </Dialog>
  )
}
