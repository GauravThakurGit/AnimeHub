import { Maximize, Minimize, RectangleHorizontal, SkipForward } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { openSmartlink, openSmartlinkWithCooldown } from '../lib/adConfig'
import { AdSlot } from './AdSlot'
import { Button } from './ui'

interface IframePlayerProps {
  src: string
  title: string
  maxAds?: number
  hasNextEpisode: boolean
  theatreMode: boolean
  onToggleTheatre: () => void
  onNextEpisode: () => void
  onViewThresholdReached: () => void
  onSaveProgress?: (positionSeconds: number, durationSeconds: number) => void
}

export function IframePlayer({
  src,
  title,
  maxAds = 0,
  hasNextEpisode,
  theatreMode,
  onToggleTheatre,
  onNextEpisode,
  onViewThresholdReached,
  onSaveProgress,
}: IframePlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [activeAd, setActiveAd] = useState<{ index: number; total: number } | null>(null)
  const [adSkipCountdown, setAdSkipCountdown] = useState(5)
  const [adsShown, setAdsShown] = useState(0)
  const [cssFullscreen, setCssFullscreen] = useState(false)

  const onViewRef = useRef(onViewThresholdReached)
  useEffect(() => {
    onViewRef.current = onViewThresholdReached
  }, [onViewThresholdReached])

  const onSaveRef = useRef(onSaveProgress)
  useEffect(() => {
    onSaveRef.current = onSaveProgress
  }, [onSaveProgress])

  const elapsedRef = useRef(0)

  // Reset ad state & elapsed timer when src/episode changes
  const [prevSrc, setPrevSrc] = useState(src)
  if (src !== prevSrc) {
    setPrevSrc(src)
    setActiveAd(null)
    setAdSkipCountdown(5)
    setAdsShown(0)
  }

  // Record watch history for embed episodes (after 3s, every 10s, and on leave)
  useEffect(() => {
    elapsedRef.current = 0
    const initialTimer = window.setTimeout(() => {
      elapsedRef.current += 3
      onSaveRef.current?.(elapsedRef.current, 0)
    }, 3000)

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        elapsedRef.current += 10
        onSaveRef.current?.(elapsedRef.current, 0)
      }
    }, 10_000)

    const handleLeave = () => {
      if (elapsedRef.current > 0) {
        onSaveRef.current?.(elapsedRef.current, 0)
      }
    }

    document.addEventListener('visibilitychange', handleLeave)
    window.addEventListener('pagehide', handleLeave)

    return () => {
      window.clearTimeout(initialTimer)
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', handleLeave)
      window.removeEventListener('pagehide', handleLeave)
      handleLeave()
    }
  }, [src])

  // Record view after 10 seconds on the watch page (only resets if src changes)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onViewRef.current()
    }, 10_000)
    return () => window.clearTimeout(timer)
  }, [src])

  // Trigger mid-roll ads (first after 45 seconds, subsequent every 4 minutes up to maxAds)
  useEffect(() => {
    if (maxAds <= 0 || adsShown >= maxAds || activeAd) return

    const delayMs = adsShown === 0 ? 45_000 : 240_000
    const timer = window.setTimeout(() => {
      const nextIndex = adsShown + 1
      setAdsShown(nextIndex)
      setAdSkipCountdown(5)
      setActiveAd({ index: nextIndex, total: maxAds })
    }, delayMs)

    return () => window.clearTimeout(timer)
  }, [activeAd, adsShown, maxAds])

  // 15s skip countdown
  useEffect(() => {
    if (!activeAd || adSkipCountdown <= 0) return
    const timer = window.setTimeout(() => {
      setAdSkipCountdown((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [activeAd, adSkipCountdown])

  useEffect(() => {
    if (!cssFullscreen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [cssFullscreen])

  function handleToggleFullscreen() {
    const container = containerRef.current
    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    if (cssFullscreen) {
      setCssFullscreen(false)
      return
    }
    if (container?.requestFullscreen) {
      void container.requestFullscreen().catch(() => {
        setCssFullscreen(true)
      })
      return
    }
    setCssFullscreen(true)
  }

  function handleSkipAd() {
    openSmartlink()
    setActiveAd(null)
  }

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className={
          cssFullscreen
            ? 'fixed inset-0 z-[9999] flex h-[100dvh] w-[100dvw] flex-col justify-center bg-black'
            : 'relative aspect-video w-full overflow-hidden rounded-[20px] bg-black shadow-lg'
        }
      >
        {cssFullscreen && (
          <button
            type="button"
            onClick={() => setCssFullscreen(false)}
            className="absolute right-3 top-3 z-40 inline-flex items-center gap-1.5 rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm cursor-pointer"
          >
            <Minimize className="h-3.5 w-3.5" aria-hidden="true" />
            Exit Fullscreen
          </button>
        )}

        {!activeAd && (
          <iframe
            src={src}
            title={title}
            sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"
            allowFullScreen
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            referrerPolicy="no-referrer-when-downgrade"
            className={cssFullscreen ? 'h-full w-full border-0' : 'h-full w-full border-0'}
          />
        )}

        {activeAd && (
          <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/90 p-4 text-white backdrop-blur-sm sm:absolute sm:inset-0 sm:z-30 sm:p-3">
            <div className="mb-3 flex w-full max-w-[320px] items-center justify-between text-xs sm:mb-2">
              <span className="rounded-full bg-white/15 px-2.5 py-1 font-semibold text-white/90">
                Ad {activeAd.index} of {activeAd.total}
              </span>
              {adSkipCountdown > 0 ? (
                <span className="rounded-full bg-white/15 px-3 py-1 font-semibold text-white/80">
                  Skip ad in {adSkipCountdown}s
                </span>
              ) : (
                <Button size="sm" onClick={handleSkipAd}>
                  Skip Ad →
                </Button>
              )}
            </div>
            <AdSlot key={`iframe-ad-${activeAd.index}`} variant="banner-300x250" />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={handleToggleFullscreen}
          leftIcon={<Maximize className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          Fullscreen
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={onToggleTheatre}
          aria-pressed={theatreMode}
          leftIcon={<RectangleHorizontal className="h-3.5 w-3.5" aria-hidden="true" />}
        >
          {theatreMode ? 'Default View' : 'Theatre Mode'}
        </Button>
        {hasNextEpisode && (
          <Button
            size="sm"
            onClick={() => {
              openSmartlinkWithCooldown()
              onNextEpisode()
            }}
            leftIcon={<SkipForward className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Next Episode
          </Button>
        )}
      </div>
    </div>
  )
}
