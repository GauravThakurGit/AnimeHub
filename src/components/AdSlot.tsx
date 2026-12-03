import { useEffect, useRef } from 'react'

export type AdSlotVariant = 'banner-300x250' | 'banner-728x90' | 'native'

interface AdSlotProps {
  variant: AdSlotVariant
  className?: string
}

declare global {
  interface Window {
    atOptions?: {
      key: string
      format: string
      height: number
      width: number
      params: Record<string, unknown>
    }
  }
}

// Serialize atOptions script loads so multiple banners on the same page don't overwrite window.atOptions
let adLoadQueue: Promise<void> = Promise.resolve()

function enqueueBannerScript(
  host: HTMLDivElement,
  options: NonNullable<Window['atOptions']>,
  src: string,
): () => void {
  let cancelled = false

  adLoadQueue = adLoadQueue.then(
    () =>
      new Promise<void>((resolve) => {
        if (cancelled) {
          resolve()
          return
        }
        host.innerHTML = ''
        window.atOptions = options

        const script = document.createElement('script')
        script.setAttribute('data-cfasync', 'false')
        script.src = src
        script.async = true
        script.onload = () => resolve()
        script.onerror = () => resolve()
        host.appendChild(script)

        // Fallback resolve so queue never stalls if blocked by adblocker
        window.setTimeout(resolve, 1500)
      }),
  )

  return () => {
    cancelled = true
    host.innerHTML = ''
  }
}

export function AdSlot({ variant, className = '' }: AdSlotProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const host = containerRef.current
    if (!host) return

    if (variant === 'banner-300x250') {
      return enqueueBannerScript(
        host,
        {
          key: 'ec8f75b497161370a0b86ba1bf5862e4',
          format: 'iframe',
          height: 250,
          width: 300,
          params: {},
        },
        'https://bauval.org/22/ec8f75b497161370a0b86ba1bf5862e4',
      )
    }

    if (variant === 'banner-728x90') {
      return enqueueBannerScript(
        host,
        {
          key: '4a3bfee2c8e428a98f1629eafc3a3705',
          format: 'iframe',
          height: 90,
          width: 728,
          params: {},
        },
        'https://bauval.org/22/4a3bfee2c8e428a98f1629eafc3a3705',
      )
    }

    // Native Banner
    host.innerHTML = ''
    const adDiv = document.createElement('div')
    adDiv.id = 'container-8505f9ab30f6577a3e821d932dec1b6e'
    host.appendChild(adDiv)

    const script = document.createElement('script')
    script.async = true
    script.setAttribute('fetchpriority', 'high')
    script.setAttribute('data-cfasync', 'false')
    script.src = 'https://bauval.org/21/8505f9ab30f6577a3e821d932dec1b6e'
    host.appendChild(script)

    return () => {
      host.innerHTML = ''
    }
  }, [variant])

  if (variant === 'banner-300x250') {
    return (
      <div className={`isolate flex items-center justify-center ${className}`}>
        <div className="relative flex h-[250px] w-[300px] max-w-full items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-black/40">
          <span className="pointer-events-none absolute text-xs text-white/45">
            Sponsored Ad
          </span>
          <div
            ref={containerRef}
            className="relative z-10 flex h-[250px] w-[300px] items-center justify-center"
          />
        </div>
      </div>
    )
  }

  if (variant === 'banner-728x90') {
    return (
      <div className={`isolate hidden md:flex items-center justify-center overflow-hidden ${className}`}>
        <div
          ref={containerRef}
          className="flex min-h-[90px] w-[728px] max-w-full items-center justify-center overflow-hidden rounded-xl bg-white/40"
        />
      </div>
    )
  }

  return (
    <div
      ref={containerRef}
      className={`isolate min-h-[90px] w-full overflow-hidden ${className}`}
    />
  )
}
