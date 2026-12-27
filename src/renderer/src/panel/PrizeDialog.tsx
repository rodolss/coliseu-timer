import { useState } from 'react'
import { playersLabel } from '@shared/format'
import type { Championship } from '@shared/model'
import { prizeSplit, prizeText, type PrizeConfig } from '@shared/prize'
import { dispatch } from '../api'
import { Dialog } from '../components/Dialog'
import { toast } from '../components/toast'
import { popularGameName } from './labels'
import { PrizeFields } from './PrizeFields'

/** "Riftbound · Standard"; just the name when it already is the game's. */
function prizeTitle(c: Championship): string {
  const game = popularGameName(c)
  return game && game.toUpperCase() !== c.name.trim().toUpperCase() ? `${game} · ${c.name}` : c.name
}

/** The prizes of a tournament, from the entries to each place: adjustable, and as a text to share. */
export function PrizeDialog({ championship: c, onClose }: { championship: Championship; onClose: () => void }) {
  const [prize, setPrize] = useState<PrizeConfig>(c.prize)
  const changed = JSON.stringify(prize) !== JSON.stringify(c.prize)
  const split = prizeSplit(c.players, prize)

  const copy = () => {
    if (!split || c.players === null) return
    void navigator.clipboard
      ?.writeText(prizeText(prizeTitle(c), c.players, prize.unit, split))
      .then(() => toast('Premiação copiada'))
      .catch(() => toast('Não foi possível copiar'))
  }
  const save = () => {
    dispatch({ type: 'championship/update', id: c.id, patch: { prize } })
    toast('Premiação salva')
    onClose()
  }

  return (
    <Dialog
      title={`Premiação · ${c.name}`}
      kicker={prizeTitle(c)}
      onClose={onClose}
      className="prize-dialog"
      actions={
        <>
          <button type="button" className="btn dialog__actions-left" disabled={!split} onClick={copy}>
            Copiar
          </button>
          <button type="button" className="btn" onClick={onClose}>
            Fechar
          </button>
          <button type="button" className="btn btn--primary" disabled={!changed} onClick={save}>
            Salvar ajustes
          </button>
        </>
      }
    >
      {c.players === null ? (
        <p className="field-hint">Informe quantos jogadores há ao iniciar o torneio, ou em Editar.</p>
      ) : (
        <p className="prize-dialog__players">{playersLabel(c.players)}</p>
      )}
      <PrizeFields value={prize} onChange={setPrize} players={c.players} />
    </Dialog>
  )
}
