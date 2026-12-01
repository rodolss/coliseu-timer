import { useEffect, useRef } from 'react'

/**
 * A window of this computer shown live (the picture follows the window as it changes). Each TV
 * captures the window itself, at a modest size and rate: the TV only needs to be readable, and
 * several TVs may be showing at once.
 */
export function LiveWindow({ sourceId, className }: { sourceId: string; className?: string }) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    let stream: MediaStream | null = null
    let cancelled = false
    // Electron's way to capture a window by the id the panel got from the desktop capturer.
    const constraints = {
      audio: false,
      video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: sourceId, maxWidth: 1920, maxHeight: 1080, maxFrameRate: 15 } }
    } as unknown as MediaStreamConstraints
    void navigator.mediaDevices
      ?.getUserMedia(constraints)
      .then((s) => {
        if (cancelled) return s.getTracks().forEach((t) => t.stop())
        stream = s
        if (video.current) video.current.srcObject = s
      })
      .catch(() => {})
    return () => {
      cancelled = true
      stream?.getTracks().forEach((t) => t.stop())
    }
  }, [sourceId])
  return <video ref={video} className={className} autoPlay muted playsInline data-testid="tv-slot-live" />
}
