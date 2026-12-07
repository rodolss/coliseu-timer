/** The animations of the patch notes, shipped with the program (src/renderer/src/assets/patch-notes/). */
const files = import.meta.glob<string>('./assets/patch-notes/**/*.{gif,png,webp}', { eager: true, query: '?url', import: 'default' })

/** Where a change's animation is loaded from ("1.10.0/widget.gif"), or null when it is not shipped. */
export function patchMedia(name: string): string | null {
  return files[`./assets/patch-notes/${name}`] ?? null
}
