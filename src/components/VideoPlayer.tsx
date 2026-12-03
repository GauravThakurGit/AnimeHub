import {
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { openSmartlink, openSmartlinkWithCooldown } from '../lib/adConfig'
import { formatDuration } from '../lib/uploadConfig'
import { AdSlot } from './AdSlot'
import { Button } from './ui'

export interface VideoPlayerProps {
  src: string
  poster?: string | null
  title: string
  initialPositionSeconds?: number
  maxAds?: number
  autoplayNext: boolean
  hasNextEpisode: boolean
  nextEpisodeTitle?: string
  theatreMode: boolean
  onToggleTheatre: () => void
  onNextEpisode: () => void
  onRefreshUrl: () => Promise<string | null>
  onViewThresholdReached: () => void
  onSaveProgress?: (positionSeconds: number, durationSeconds: number) => void
}

function getMidRollTriggerTime(duration: number, adIndex: number, maxAds: number): number {
  const firstTrigger = duration >= 120 ? Math.min(60, duration * 0.25) : duration / (maxAds + 1)
  if (adIndex === 1 || maxAds <= 1) return firstTrigger
  const remaining = Math.max(0, duration - firstTrigger)
  return firstTrigger + (remaining * (adIndex - 1)) / maxAds
}

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const

export function VideoPlayer({
  src,
  poster,
  title,
  initialPositionSeconds = 0,
  maxAds = 0,
  autoplayNext,
  hasNextEpisode,
  nextEpisodeTitle,
  theatreMode,
  onToggleTheatre,
  onNextEpisode,
  onRefreshUrl,
  onViewThresholdReached,
  onSaveProgress,
}: VideoPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const [isPlaying, setIsPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolume] = useState(1)
  const [isMuted, setIsMuted] = useState(false)
  const [playbackRate, setPlaybackRate] = useState(1)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [cssFullscreen, setCssFullscreen] = useState(false)
  const [showControls, setShowControls] = useState(true)
  const [countdown, setCountdown] = useState<number | null>(null)
  const [activeAd, setActiveAd] = useState<{ index: number; total: number } | null>(null)
  const [adSkipCountdown, setAdSkipCountdown] = useState(5)

  // Track position restoration when refreshing an expired signed URL
  const restoreStateRef = useRef<{ time: number; shouldPlay: boolean } | null>(null)
  const refreshingRef = useRef(false)
  const readyForProgressRef = useRef(false)
  const initialSeekDoneRef = useRef(false)
  const lastSavedPlaybackSecRef = useRef(0)
  const seekDebounceRef = useRef<number | null>(null)
  const onSaveProgressRef = useRef(onSaveProgress)
  useEffect(() => {
    onSaveProgressRef.current = onSaveProgress
  }, [onSaveProgress])

  // Track actual playback seconds for view counting
  const watchedSecondsRef = useRef(0)
  const lastTimeUpdateRef = useRef<number | null>(null)
  const viewRecordedRef = useRef(false)
  const shownAdIndicesRef = useRef<Set<number>>(new Set())

  // Reset view & resume tracking when title/episode changes
  useEffect(() => {
    watchedSecondsRef.current = 0
    lastTimeUpdateRef.current = null
    viewRecordedRef.current = false
    readyForProgressRef.current = false
    initialSeekDoneRef.current = false
    lastSavedPlaybackSecRef.current = 0
    shownAdIndicesRef.current = new Set()
  }, [title])

  const emitSaveProgress = useCallback(() => {
    const video = videoRef.current
    if (!video || !readyForProgressRef.current) return
    const dur = Number.isFinite(video.duration) ? video.duration : 0
    if (dur <= 0) return
    onSaveProgressRef.current?.(video.currentTime, dur)
  }, [])

  // Save on tab hide / close and on unmount (episode change)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        emitSaveProgress()
      }
    }
    const handlePageHide = () => {
      emitSaveProgress()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pagehide', handlePageHide)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pagehide', handlePageHide)
      emitSaveProgress()
    }
  }, [emitSaveProgress, title])

  const togglePlay = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    if (video.paused || video.ended) {
      void video.play()
    } else {
      video.pause()
    }
  }, [])

  const seekBy = useCallback((deltaSeconds: number) => {
    const video = videoRef.current
    if (!video) return
    const next = Math.min(
      Math.max(0, video.currentTime + deltaSeconds),
      video.duration || Infinity,
    )
    video.currentTime = next
    setCurrentTime(next)
  }, [])

  const toggleMute = useCallback(() => {
    const video = videoRef.current
    if (!video) return
    video.muted = !video.muted
    setIsMuted(video.muted)
  }, [])

  const toggleFullscreen = useCallback(() => {
    const container = containerRef.current
    const video = videoRef.current as (HTMLVideoElement & {
      webkitEnterFullscreen?: () => void
      webkitExitFullscreen?: () => void
      webkitDisplayingFullscreen?: boolean
    }) | null

    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    if (cssFullscreen) {
      setCssFullscreen(false)
      setIsFullscreen(false)
      return
    }

    const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent)
    if (isIOS && video?.webkitEnterFullscreen) {
      video.webkitEnterFullscreen()
      return
    }

    if (container?.requestFullscreen) {
      void container.requestFullscreen().catch(() => {
        setCssFullscreen(true)
        setIsFullscreen(true)
      })
      return
    }

    if (video?.webkitEnterFullscreen) {
      video.webkitEnterFullscreen()
      return
    }

    setCssFullscreen(true)
    setIsFullscreen(true)
  }, [cssFullscreen])

  const togglePiP = useCallback(() => {
    const video = videoRef.current
    if (!video || !document.pictureInPictureEnabled) return
    if (document.pictureInPictureElement) {
      void document.exitPictureInPicture()
    } else {
      void video.requestPictureInPicture()
    }
  }, [])

  // Fullscreen state listener (including iOS Safari webkitbeginfullscreen/webkitendfullscreen)
  useEffect(() => {
    function handleFsChange() {
      setIsFullscreen(Boolean(document.fullscreenElement))
    }
    const video = videoRef.current
    function handleWebkitBegin() {
      setIsFullscreen(true)
    }
    function handleWebkitEnd() {
      setIsFullscreen(false)
    }
    document.addEventListener('fullscreenchange', handleFsChange)
    video?.addEventListener('webkitbeginfullscreen', handleWebkitBegin)
    video?.addEventListener('webkitendfullscreen', handleWebkitEnd)
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange)
      video?.removeEventListener('webkitbeginfullscreen', handleWebkitBegin)
      video?.removeEventListener('webkitendfullscreen', handleWebkitEnd)
    }
  }, [])

  // Keyboard shortcuts (disabled while typing or during mid-roll ad)
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (activeAd) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      const key = event.key.toLowerCase()
      if (event.code === 'Space' || key === 'k') {
        event.preventDefault()
        togglePlay()
      } else if (key === 'j') {
        event.preventDefault()
        seekBy(-10)
      } else if (key === 'l') {
        event.preventDefault()
        seekBy(10)
      } else if (key === 'm') {
        event.preventDefault()
        toggleMute()
      } else if (key === 'f') {
        event.preventDefault()
        toggleFullscreen()
      } else if (key === 't') {
        event.preventDefault()
        onToggleTheatre()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [activeAd, onToggleTheatre, seekBy, toggleFullscreen, toggleMute, togglePlay])

  // Mid-roll ad 5s skip countdown
  useEffect(() => {
    if (!activeAd || adSkipCountdown <= 0) return
    const timer = window.setTimeout(() => {
      setAdSkipCountdown((prev) => Math.max(0, prev - 1))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [activeAd, adSkipCountdown])

  const handleSkipAd = useCallback(() => {
    openSmartlink()
    setActiveAd(null)
    if (videoRef.current) {
      void videoRef.current.play()
    }
  }, [])

  // Autoplay next 5-second countdown timer
  useEffect(() => {
    if (countdown === null) return
    if (countdown <= 0) {
      onNextEpisode()
      return
    }
    const timer = window.setTimeout(() => {
      setCountdown((c) => (c !== null ? c - 1 : null))
    }, 1000)
    return () => window.clearTimeout(timer)
  }, [countdown, onNextEpisode])

  // Proactively refresh signed URL every 95 seconds (before 120s TTL) without losing position
  useEffect(() => {
    const interval = window.setInterval(async () => {
      const video = videoRef.current
      if (!video || refreshingRef.current) return
      refreshingRef.current = true
      try {
        restoreStateRef.current = {
          time: video.currentTime,
          shouldPlay: !video.paused && !video.ended,
        }
        await onRefreshUrl()
      } finally {
        refreshingRef.current = false
      }
    }, 95_000)

    return () => window.clearInterval(interval)
  }, [onRefreshUrl])

  async function handleVideoError() {
    const video = videoRef.current
    if (!video || refreshingRef.current) return
    refreshingRef.current = true
    try {
      restoreStateRef.current = {
        time: video.currentTime,
        shouldPlay: !video.paused && !video.ended,
      }
      await onRefreshUrl()
    } finally {
      refreshingRef.current = false
    }
  }

  function handleLoadedMetadata() {
    const video = videoRef.current
    if (!video) return
    const dur = video.duration || 0
    setDuration(dur)
    video.playbackRate = playbackRate
    video.volume = volume
    video.muted = isMuted

    if (restoreStateRef.current) {
      const { time, shouldPlay } = restoreStateRef.current
      restoreStateRef.current = null
      video.currentTime = time
      setCurrentTime(time)
      if (shouldPlay) {
        void video.play()
      }
    } else if (!initialSeekDoneRef.current) {
      initialSeekDoneRef.current = true
      if (initialPositionSeconds > 0 && (dur === 0 || initialPositionSeconds < dur - 2)) {
        video.currentTime = initialPositionSeconds
        setCurrentTime(initialPositionSeconds)
        if (maxAds > 0 && dur > 0) {
          for (let i = 1; i <= maxAds; i += 1) {
            const triggerAt = getMidRollTriggerTime(dur, i, maxAds)
            if (initialPositionSeconds >= triggerAt) {
              shownAdIndicesRef.current.add(i)
            }
          }
        }
      }
    }
    readyForProgressRef.current = true
  }

  function handleTimeUpdate() {
    const video = videoRef.current
    if (!video) return
    const now = video.currentTime
    setCurrentTime(now)

    if (!video.paused && !video.ended) {
      if (lastTimeUpdateRef.current !== null) {
        const delta = now - lastTimeUpdateRef.current
        if (delta > 0 && delta < 2) {
          watchedSecondsRef.current += delta
          lastSavedPlaybackSecRef.current += delta
        }
      }
      lastTimeUpdateRef.current = now

      if (lastSavedPlaybackSecRef.current >= 10) {
        lastSavedPlaybackSecRef.current = 0
        emitSaveProgress()
      }

      const threshold =
        video.duration > 0 ? Math.min(30, video.duration / 2) : 30
      if (!viewRecordedRef.current && watchedSecondsRef.current >= threshold) {
        viewRecordedRef.current = true
        onViewThresholdReached()
      }

      // Check mid-roll ad triggers
      if (maxAds > 0 && video.duration > 5 && !activeAd) {
        for (let i = 1; i <= maxAds; i += 1) {
          if (shownAdIndicesRef.current.has(i)) continue
          const triggerAt = getMidRollTriggerTime(video.duration, i, maxAds)
          if (now >= triggerAt) {
            shownAdIndicesRef.current.add(i)
            video.pause()
            setAdSkipCountdown(5)
            setActiveAd({ index: i, total: maxAds })
            break
          }
        }
      }
    }
  }

  function handleSeeked() {
    if (seekDebounceRef.current) {
      window.clearTimeout(seekDebounceRef.current)
    }
    seekDebounceRef.current = window.setTimeout(() => {
      emitSaveProgress()
    }, 450)
  }

  function handleEnded() {
    setIsPlaying(false)
    lastTimeUpdateRef.current = null
    emitSaveProgress()
    if (hasNextEpisode && autoplayNext) {
      setCountdown(5)
    }
  }

  function handleVolumeChange(nextVol: number) {
    const video = videoRef.current
    setVolume(nextVol)
    if (!video) return
    video.volume = nextVol
    video.muted = nextVol === 0
    setIsMuted(nextVol === 0)
  }

  function handleSpeedChange(nextRate: number) {
    setPlaybackRate(nextRate)
    if (videoRef.current) {
      videoRef.current.playbackRate = nextRate
    }
  }

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0

  return (
    <div
      ref={containerRef}
      onMouseMove={() => setShowControls(true)}
      onTouchStart={() => setShowControls(true)}
      className={`group overflow-hidden bg-black shadow-lg select-none ${
        cssFullscreen
          ? 'fixed inset-0 z-50 flex items-center justify-center'
          : 'relative aspect-video w-full rounded-[20px]'
      }`}
    >
      <video
        ref={videoRef}
        src={src}
        poster={poster ?? undefined}
        playsInline
        preload="metadata"
        onClick={togglePlay}
        onPlay={() => {
          setIsPlaying(true)
          setCountdown(null)
        }}
        onPause={() => {
          setIsPlaying(false)
          lastTimeUpdateRef.current = null
          emitSaveProgress()
        }}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onSeeked={handleSeeked}
        onEnded={handleEnded}
        onError={() => void handleVideoError()}
        className="h-full w-full object-contain cursor-pointer"
        aria-label={title}
      />

      {/* Mid-Roll Ad Overlay (fullscreen modal on mobile so 300x250 never clips) */}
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
          <AdSlot key={`midroll-${activeAd.index}`} variant="banner-300x250" />
        </div>
      )}

      {/* Autoplay Next 5s Countdown Overlay */}
      {countdown !== null && hasNextEpisode && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/75 p-4 text-center text-white backdrop-blur-sm">
          <p className="text-xs uppercase tracking-wider text-white/75">
            Up Next in {countdown}s
          </p>
          {nextEpisodeTitle && (
            <p className="mt-1 max-w-md text-sm font-bold sm:text-base">
              {nextEpisodeTitle}
            </p>
          )}
          <div className="mt-4 flex gap-2.5">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setCountdown(null)}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setCountdown(null)
                onNextEpisode()
              }}
              leftIcon={<Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />}
            >
              Play Now
            </Button>
          </div>
        </div>
      )}

      {/* Custom Player Controls */}
      <div
        className={`absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2.5 pb-2.5 pt-8 text-white transition-opacity duration-200 sm:px-4 sm:pb-3 ${
          showControls || !isPlaying ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
      >
        {/* Seek Bar */}
        <div className="mb-2 flex items-center gap-2">
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            aria-label="Seek video"
            onChange={(e) => {
              const next = Number(e.target.value)
              if (videoRef.current) videoRef.current.currentTime = next
              setCurrentTime(next)
            }}
            style={{
              background: `linear-gradient(to right, #E8895A ${progressPct}%, rgba(255,255,255,0.3) ${progressPct}%)`,
            }}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full accent-[#E8895A]"
          />
        </div>

        {/* Control Row */}
        <div className="flex items-center justify-between gap-1 sm:gap-2">
          <div className="flex items-center gap-0.5 sm:gap-1.5 min-w-0">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
            >
              {isPlaying ? (
                <Pause className="h-4 w-4 fill-current" aria-hidden="true" />
              ) : (
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => seekBy(-10)}
              aria-label="Rewind 10 seconds"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => seekBy(10)}
              aria-label="Forward 10 seconds"
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
            >
              <RotateCw className="h-4 w-4" aria-hidden="true" />
            </button>

            {hasNextEpisode && (
              <button
                type="button"
                onClick={() => {
                  openSmartlinkWithCooldown()
                  onNextEpisode()
                }}
                aria-label="Next episode"
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <SkipForward className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            {/* Volume */}
            <div className="hidden sm:flex items-center gap-1.5 ml-1">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                aria-label="Volume"
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="h-1 w-16 cursor-pointer accent-[#E8895A]"
              />
            </div>

            <span className="ml-1 text-[11px] font-medium tabular-nums text-white/90 sm:text-xs">
              {formatDuration(currentTime)} / {formatDuration(duration)}
            </span>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 sm:hidden cursor-pointer"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>

            <select
              aria-label="Playback speed"
              value={playbackRate}
              onChange={(e) => handleSpeedChange(Number(e.target.value))}
              className="h-7 rounded-lg bg-white/15 px-1.5 text-[11px] font-semibold text-white cursor-pointer"
            >
              {SPEED_OPTIONS.map((rate) => (
                <option key={rate} value={rate} className="bg-ink text-white">
                  {rate}x
                </option>
              ))}
            </select>

            {typeof document !== 'undefined' && document.pictureInPictureEnabled && (
              <button
                type="button"
                onClick={togglePiP}
                aria-label="Picture in Picture"
                className="hidden sm:flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <PictureInPicture2 className="h-4 w-4" aria-hidden="true" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheatre}
              aria-label="Theatre mode"
              aria-pressed={theatreMode}
              className="hidden md:flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
            >
              <RectangleHorizontal className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
