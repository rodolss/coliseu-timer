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

/** The store's logo: its own, or the Coliseu one. */
export function brandLogo(settings: { storeLogo: string | null } | undefined): string {
  return settings?.storeLogo ? mediaSrc(settings.storeLogo) : LOGO_SRC
}

/** The store's name, shown with its logo. */
export function brandName(settings: { storeName: string } | undefined): string {
  return settings?.storeName.trim() || 'ColiseuTCG'
}
