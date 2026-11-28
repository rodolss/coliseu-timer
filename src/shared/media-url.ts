export const MEDIA_SCHEME = 'coliseu-media'

/** URL a renderer uses to load a file the user imported (image or sound). */
export function mediaUrl(file: string): string {
  return `${MEDIA_SCHEME}://media/${encodeURIComponent(file)}`
}

export function mediaFileFromUrl(url: string): string {
  return decodeURIComponent(new URL(url).pathname.replace(/^\/+/, ''))
}
