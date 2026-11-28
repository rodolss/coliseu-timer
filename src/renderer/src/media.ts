import { isGameLogo, logoFile } from '@shared/game-logos'
import { mediaUrl } from '@shared/media-url'

export const LOGO_SRC = './coliseutcg-logo.png'

export function mediaSrc(file: string): string {
  return mediaUrl(file)
}

/** Where a preset/championship image is loaded from: a shipped game logo or a file the user uploaded. */
export function imageSrc(image: string): string {
  return isGameLogo(image) ? `./${logoFile(image)}` : mediaSrc(image)
}
