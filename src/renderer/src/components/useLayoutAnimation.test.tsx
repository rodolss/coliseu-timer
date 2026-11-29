import { render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useLayoutAnimation } from './useLayoutAnimation'

function Grid({ ids }: { ids: string[] }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutAnimation(ref, ids.join('|'))
  return (
    <div ref={ref}>
      {ids.map((id) => (
        <div key={id} data-flip={id} />
      ))}
    </div>
  )
}

// Each box is as wide as the row shared by all of them, like the TV grid.
let animate: ReturnType<typeof vi.fn>
const originalAnimate = Element.prototype.animate
const originalRect = Element.prototype.getBoundingClientRect
beforeEach(() => {
  animate = vi.fn()
  Element.prototype.animate = animate as unknown as typeof Element.prototype.animate
  Element.prototype.getBoundingClientRect = function (this: Element) {
    const all = Array.from(this.parentElement?.children ?? [])
    const width = 1200 / Math.max(1, all.length)
    const left = all.indexOf(this) * width
    return { left, top: 0, width, height: 600, right: left + width, bottom: 600, x: left, y: 0, toJSON: () => ({}) } as DOMRect
  }
})
afterEach(() => {
  Element.prototype.animate = originalAnimate
  Element.prototype.getBoundingClientRect = originalRect
})

const callsFor = (id: string) =>
  animate.mock.contexts.flatMap((el, i) => ((el as HTMLElement).dataset.flip === id ? [animate.mock.calls[i]] : []))

test('nothing animates when the grid first appears', () => {
  render(<Grid ids={['a']} />)
  expect(animate).not.toHaveBeenCalled()
})

test('a new box fades and grows in; the boxes already there glide and resize from where they were', () => {
  const { rerender } = render(<Grid ids={['a']} />)
  rerender(<Grid ids={['a', 'b']} />)
  const [inFrames] = callsFor('b')[0]!
  expect(inFrames[0]).toMatchObject({ opacity: 0 })
  const [moveFrames] = callsFor('a')[0]!
  // 'a' was 1200 wide and is now 600: it starts scaled 2x and shrinks to its new size.
  expect(moveFrames[0].transform).toBe('translate(0px, 0px) scale(2, 1)')
  expect(moveFrames[1].transform).toBe('none')
})

test('when a box leaves, the others grow smoothly into the space', () => {
  const { rerender } = render(<Grid ids={['a', 'b']} />)
  rerender(<Grid ids={['b']} />)
  const [frames] = callsFor('b')[0]!
  expect(frames[0].transform).toBe('translate(600px, 0px) scale(0.5, 1)')
})
