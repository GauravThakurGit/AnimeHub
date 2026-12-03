export const ADSTERRA_SMARTLINK_URL =
  import.meta.env.VITE_ADSTERRA_SMARTLINK_URL?.trim() ||
  'https://asiafilm.org/4/91c632a1f0ecefdd49bfbdfef08abadb'

const COOLDOWN_MS = 5 * 60 * 1000 // 5 minutes
const COOLDOWN_STORAGE_KEY = 'aniglass_smartlink_nav_ts'

/**
 * Direct Smartlink open for explicit ad/download actions (Skip Ad, Download).
 */
export function openSmartlink(): void {
  if (!ADSTERRA_SMARTLINK_URL) return
  window.open(ADSTERRA_SMARTLINK_URL, '_blank', 'noopener,noreferrer')
}

/**
 * Cooldown-protected Smartlink open (max once every 5 minutes) for browsing/navigation clicks.
 */
export function openSmartlinkWithCooldown(): void {
  if (!ADSTERRA_SMARTLINK_URL) return
  try {
    const lastTs = Number(sessionStorage.getItem(COOLDOWN_STORAGE_KEY) ?? '0')
    const now = Date.now()
    if (Number.isFinite(lastTs) && now - lastTs < COOLDOWN_MS) {
      return
    }
    sessionStorage.setItem(COOLDOWN_STORAGE_KEY, String(now))
    window.open(ADSTERRA_SMARTLINK_URL, '_blank', 'noopener,noreferrer')
  } catch {
    // Ignore storage errors
  }
}
