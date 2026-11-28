import { mediaUrl } from '@shared/media-url'

export const LOGO_SRC = './coliseutcg-logo.png'

export function mediaSrc(file: string): string {
  return mediaUrl(file)
}
