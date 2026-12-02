import type { PatchNote } from '@shared/patch-notes'
import { Dialog } from '../components/Dialog'

/** What is new in this version: shown once, the first time the program opens after an update. */
export function PatchNotesDialog({ notes, onClose }: { notes: PatchNote; onClose: () => void }) {
  return (
    <Dialog
      title={`Novidades da versão ${notes.version}`}
      kicker="Programa atualizado"
      onClose={onClose}
      wide
      actions={
        <button type="button" className="btn btn--primary" onClick={onClose} autoFocus>
          Entendi
        </button>
      }
    >
      <p className="dialog__hint">{notes.title}</p>
      <ul className="patch-notes">
        {notes.items.map((item) => (
          <li key={item.heading}>
            <strong>{item.heading}</strong>
            <span>{item.text}</span>
          </li>
        ))}
      </ul>
    </Dialog>
  )
}
