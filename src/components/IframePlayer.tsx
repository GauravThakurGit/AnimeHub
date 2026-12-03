import { RectangleHorizontal, SkipForward } from 'lucide-react'
import { useEffect, useState } from 'react'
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
}: IframePlayerProps) {
  const [activeAd, setActiveAd] = useState<{ index: number; total: number } | null>(null)
  const [adSkipCountdown, setAdSkipCountdown] = useState(15)
  const [adsShown, setAdsShown] = useState(0)

  // Reset ad state when src/episode changes
  const [prevSrc, setPrevSrc] = useState(src)
  if (src !== prevSrc) {
    setPrevSrc(src)
    setActiveAd(null)
    setAdSkipCountdown(15)
    setAdsShown(0)
  }

  // Record view after 30 seconds
  useEffect(() => {
    const timer = window.setTimeout(() => {
      onViewThresholdReached()
    }, 30_000)
    return () => window.clearTimeout(timer)
  }, [src, onViewThresholdReached])

  // Trigger mid-roll ads (first at 10s, subsequent every 5 minutes up to maxAds)
  useEffect(() => {
    if (maxAds <= 0 || adsShown >= maxAds || activeAd) return

    const delayMs = adsShown === 0 ? 10_000 : 300_000
    const timer = window.setTimeout(() => {
      const nextIndex = adsShown + 1
      setAdsShown(nextIndex)
      setAdSkipCountdown(15)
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

  return (
    <div className="space-y-2">
      <div className="relative aspect-video w-full overflow-hidden rounded-[20px] bg-black shadow-lg">
        {!activeAd && (
          <iframe
            src={src}
            title={title}
            allowFullScreen
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            referrerPolicy="no-referrer-when-downgrade"
            className="h-full w-full border-0"
          />
        )}

        {activeAd && (
          <div className="absolute inset-0 z-30 flex flex-col items-center justify-center bg-black/85 p-3 text-white backdrop-blur-sm">
            <div className="mb-2 flex w-full max-w-[320px] items-center justify-between text-xs">
              <span className="rounded-full bg-white/15 px-2.5 py-1 font-semibold text-white/90">
                Ad {activeAd.index} of {activeAd.total}
              </span>
              {adSkipCountdown > 0 ? (
                <span className="rounded-full bg-white/15 px-3 py-1 font-semibold text-white/80">
                  Skip ad in {adSkipCountdown}s
                </span>
              ) : (
                <Button size="sm" onClick={() => setActiveAd(null)}>
                  Skip Ad →
                </Button>
              )}
            </div>
            <AdSlot key={`iframe-ad-${activeAd.index}`} variant="banner-300x250" />
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2">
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
            onClick={onNextEpisode}
            leftIcon={<SkipForward className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Next Episode
          </Button>
        )}
      </div>
    </div>
  )
}
