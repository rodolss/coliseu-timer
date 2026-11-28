import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { net, protocol } from 'electron'
import { MEDIA_SCHEME, mediaFileFromUrl } from '@shared/media-url'
import { isSafeMediaName } from './media-files'

/** Must run before `app.whenReady()`. */
export function registerMediaScheme(): void {
  protocol.registerSchemesAsPrivileged([
    { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
  ])
}

export function handleMediaProtocol(mediaDir: string): void {
  protocol.handle(MEDIA_SCHEME, (request) => {
    const name = mediaFileFromUrl(request.url)
    if (!isSafeMediaName(name)) return new Response('not found', { status: 404 })
    return net.fetch(pathToFileURL(join(mediaDir, name)).toString())
  })
}
