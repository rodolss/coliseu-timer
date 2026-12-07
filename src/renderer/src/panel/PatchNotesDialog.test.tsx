import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import type { PatchNote } from '@shared/patch-notes'
import { PatchNotesDialog } from './PatchNotesDialog'

const notes: PatchNote = {
  version: '2.0.0',
  title: 'Mesas e widget',
  items: [
    { heading: 'Mesas de cada torneio', text: 'Escolha a primeira mesa.', kind: 'novo', where: 'Campeonatos › Iniciar', media: '2.0.0/mesas.gif' },
    { heading: 'Widget arrastável', text: 'Arraste para onde quiser.', kind: 'melhoria' },
    { heading: 'TV que volta sozinha', text: 'O timer volta para a TV certa.', kind: 'correcao' }
  ]
}

const media = (name: string) => (name === '2.0.0/mesas.gif' ? '/assets/mesas.gif' : null)

function show(onClose = vi.fn()) {
  render(<PatchNotesDialog notes={notes} onClose={onClose} mediaSrc={media} />)
  return onClose
}

const heading = (name: string) => screen.queryByRole('heading', { name })

describe('the notes of a version, one change per page', () => {
  test('the first change, with its tag, where to find it and its animation', () => {
    show()
    expect(screen.getByRole('dialog', { name: 'Novidades da versão 2.0.0' })).toHaveTextContent('Mesas e widget')
    expect(heading('Mesas de cada torneio')).toBeInTheDocument()
    expect(heading('Widget arrastável')).not.toBeInTheDocument()
    expect(screen.getByText('1 de 3')).toBeInTheDocument()
    expect(screen.getByText('Novo')).toBeInTheDocument()
    expect(screen.getByText('Campeonatos › Iniciar')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Mesas de cada torneio' })).toHaveAttribute('src', '/assets/mesas.gif')
  })

  test('a change without an animation shows a poster instead', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }))
    expect(heading('Widget arrastável')).toBeInTheDocument()
    expect(screen.getByText('Melhoria')).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'Widget arrastável' })).not.toBeInTheDocument()
    expect(screen.getByTestId('patch-poster')).toBeInTheDocument()
  })

  test('Próxima and Anterior turn the pages; the last one closes the window', () => {
    const onClose = show()
    expect(screen.getByRole('button', { name: 'Anterior' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }))
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(heading('Mesas de cada torneio')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }))
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }))
    expect(heading('TV que volta sozinha')).toBeInTheDocument()
    expect(screen.getByText('Correção')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Próxima' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
    expect(onClose).toHaveBeenCalled()
  })

  test('the steps jump straight to a change and say which one is open', () => {
    show()
    const steps = screen.getByRole('navigation', { name: 'Novidades' })
    expect(steps.querySelectorAll('button')).toHaveLength(3)
    fireEvent.click(screen.getByRole('button', { name: 'TV que volta sozinha' }))
    expect(heading('TV que volta sozinha')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'TV que volta sozinha' })).toHaveAttribute('aria-current', 'step')
    expect(screen.getByText('3 de 3')).toBeInTheDocument()
  })

  test('the arrow keys turn the pages, never past the first or the last', () => {
    show()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(heading('Mesas de cada torneio')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(heading('Widget arrastável')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    fireEvent.keyDown(window, { key: 'ArrowRight' })
    expect(heading('TV que volta sozinha')).toBeInTheDocument()
    fireEvent.keyDown(window, { key: 'ArrowLeft' })
    expect(heading('Widget arrastável')).toBeInTheDocument()
  })

  test('a version with a single change has no steps', () => {
    render(<PatchNotesDialog notes={{ ...notes, items: [notes.items[1]!] }} onClose={vi.fn()} mediaSrc={media} />)
    expect(screen.queryByRole('navigation', { name: 'Novidades' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Entendi' })).toBeInTheDocument()
  })
})
