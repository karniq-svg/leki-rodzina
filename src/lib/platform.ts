export function isIos(ua: string = navigator.userAgent): boolean {
  if (/iPad|iPhone|iPod/.test(ua)) return true
  // iPadOS reports itself as a Mac
  return /Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1
}

/** Running as an app added to the home screen (not in a browser tab). */
export function isStandalone(): boolean {
  const media = typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches
  return media || (navigator as Navigator & { standalone?: boolean }).standalone === true
}
