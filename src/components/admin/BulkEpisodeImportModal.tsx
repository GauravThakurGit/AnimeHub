import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, CheckCircle2, FileCode2, Link2 } from 'lucide-react'
import { useState } from 'react'
import {
  saveMultipleEpisodes,
  type AdminAnimeRow,
} from '../../services/adminService'
import { Button, Input, Modal, Select, useToast } from '../ui'

interface ParsedEpisodeMeta {
  episodeNumber: number
  title: string
  thumbnailUrl: string | null
}

interface BulkEpisodeImportModalProps {
  open: boolean
  onClose: () => void
  animeList: AdminAnimeRow[]
  defaultAnimeId: string
  defaultSeason: string
}

function extractEpisodesFromHtml(html: string): ParsedEpisodeMeta[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')

  const cards = Array.from(doc.querySelectorAll('article.episodes, li'))
    .filter((el) => el.querySelector('.entry-title'))

  const targets =
    cards.length > 0
      ? cards
      : Array.from(doc.querySelectorAll('.entry-header'))
          .map((h) => h.parentElement)
          .filter((p): p is HTMLElement => Boolean(p))

  const seen = new Set<number>()
  const results: ParsedEpisodeMeta[] = []

  targets.forEach((node, idx) => {
    const titleEl = node.querySelector('.entry-title')
    const title = titleEl?.textContent?.trim() ?? ''
    if (!title) return

    const numText = node.querySelector('.num-epi')?.textContent?.trim() ?? ''
    const parsedNum = Number.parseInt(numText, 10)
    const episodeNumber =
      Number.isFinite(parsedNum) && parsedNum > 0 ? parsedNum : idx + 1

    if (seen.has(episodeNumber)) return
    seen.add(episodeNumber)

    const imgEl = node.querySelector('img')
    const rawThumb =
      imgEl?.getAttribute('data-src')?.trim() ||
      imgEl?.getAttribute('src')?.trim() ||
      ''

    let thumbnailUrl: string | null = null
    if (rawThumb && !rawThumb.startsWith('data:')) {
      thumbnailUrl = rawThumb.startsWith('//') ? `https:${rawThumb}` : rawThumb
    }

    results.push({
      episodeNumber,
      title,
      thumbnailUrl,
    })
  })

  return results.sort((a, b) => a.episodeNumber - b.episodeNumber)
}

function parseVideoUrls(rawText: string): string[] {
  return rawText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const match = line.match(/(https?:\/\/\S+)/i)
      return match ? match[1] : ''
    })
    .filter(Boolean)
}

export function BulkEpisodeImportModal({
  open,
  onClose,
  animeList,
  defaultAnimeId,
  defaultSeason,
}: BulkEpisodeImportModalProps) {
  const queryClient = useQueryClient()
  const { showToast } = useToast()

  const [step, setStep] = useState<1 | 2>(1)
  const [animeId, setAnimeId] = useState(defaultAnimeId || animeList[0]?.id || '')
  const [seasonNumber, setSeasonNumber] = useState(defaultSeason || '1')
  const [maxAds, setMaxAds] = useState('2')
  const [isPublished, setIsPublished] = useState(true)

  const [rawHtml, setRawHtml] = useState('')
  const [extracted, setExtracted] = useState<ParsedEpisodeMeta[]>([])
  const [rawLinks, setRawLinks] = useState('')
  const [saving, setSaving] = useState(false)

  const [prevOpen, setPrevOpen] = useState(open)
  if (open !== prevOpen) {
    setPrevOpen(open)
    if (open) {
      setStep(1)
      setAnimeId(defaultAnimeId || animeList[0]?.id || '')
      setSeasonNumber(defaultSeason || '1')
      setMaxAds('2')
      setIsPublished(true)
      setRawHtml('')
      setExtracted([])
      setRawLinks('')
    }
  }

  function handleExtract() {
    if (!rawHtml.trim()) {
      showToast('Paste the HTML snippet first.', 'error')
      return
    }
    const items = extractEpisodesFromHtml(rawHtml)
    if (items.length === 0) {
      showToast('No episodes found. Make sure the HTML has .entry-title / .num-epi.', 'error')
      return
    }
    setExtracted(items)
    showToast(`Extracted ${items.length} episodes!`, 'success')
  }

  const parsedUrls = parseVideoUrls(rawLinks)

  async function handleSaveAll() {
    if (!animeId) {
      showToast('Select an anime series.', 'error')
      return
    }
    if (extracted.length === 0) {
      showToast('Extract episodes first.', 'error')
      return
    }
    if (parsedUrls.length === 0) {
      showToast('Paste at least one video link.', 'error')
      return
    }

    setSaving(true)
    try {
      const season = Math.max(1, Number(seasonNumber) || 1)
      const adsCount = Math.min(10, Math.max(0, Number(maxAds) || 0))

      const rows = extracted.slice(0, parsedUrls.length).map((ep, idx) => ({
        anime_id: animeId,
        season_number: season,
        episode_number: ep.episodeNumber,
        title: ep.title,
        description: '',
        video_path: parsedUrls[idx],
        thumbnail_url: ep.thumbnailUrl,
        duration_seconds: 0,
        max_ads: adsCount,
        is_published: isPublished,
      }))

      await saveMultipleEpisodes(rows)
      void queryClient.invalidateQueries({ queryKey: ['admin-episodes'] })
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard-stats'] })
      showToast(`Saved ${rows.length} episodes successfully!`, 'success')
      onClose()
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Bulk import failed.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title="Add Multiple Episodes"
      description={
        step === 1
          ? 'Step 1 of 2: Paste HTML to extract episode numbers, titles, and thumbnails.'
          : 'Step 2 of 2: Paste one video link per line.'
      }
      size="lg"
    >
      <div className="space-y-4 max-h-[75vh] overflow-y-auto pr-1">
        {step === 1 ? (
          <>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Select
                label="Anime"
                value={animeId}
                onChange={(e) => setAnimeId(e.target.value)}
                options={animeList.map((a) => ({ value: a.id, label: a.title }))}
              />
              <Input
                label="Season number"
                type="number"
                min={1}
                value={seasonNumber}
                onChange={(e) => setSeasonNumber(e.target.value)}
              />
              <Input
                label="Max mid-roll ads"
                type="number"
                min={0}
                max={10}
                value={maxAds}
                onChange={(e) => setMaxAds(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-ink mb-1.5">
                Paste HTML Snippet
              </label>
              <textarea
                rows={6}
                value={rawHtml}
                onChange={(e) => setRawHtml(e.target.value)}
                placeholder="Paste the episode list HTML (<ul id='episode_by_temp'>... or full page HTML)..."
                className="w-full rounded-[16px] glass-surface p-3 font-mono text-xs text-ink"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="secondary"
                onClick={handleExtract}
                leftIcon={<FileCode2 className="h-4 w-4" aria-hidden="true" />}
              >
                Fetch / Extract Episodes
              </Button>

              <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPublished}
                  onChange={(e) => setIsPublished(e.target.checked)}
                  className="h-4 w-4 accent-[var(--color-accent)]"
                />
                Publish immediately
              </label>
            </div>

            {extracted.length > 0 && (
              <div className="space-y-2 rounded-2xl glass-surface p-3">
                <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  Extracted {extracted.length} episodes:
                </p>
                <div className="max-h-52 divide-y divide-ink/10 overflow-y-auto">
                  {extracted.map((ep) => (
                    <div key={ep.episodeNumber} className="flex items-center gap-3 py-2">
                      {ep.thumbnailUrl ? (
                        <img
                          src={ep.thumbnailUrl}
                          alt={ep.title}
                          className="aspect-video h-9 rounded object-cover shrink-0 bg-ink/10"
                        />
                      ) : (
                        <div className="aspect-video h-9 rounded bg-ink/10 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-ink">
                          Ep {ep.episodeNumber}: {ep.title}
                        </p>
                        <p className="truncate text-[10px] text-ink-muted">
                          {ep.thumbnailUrl ?? 'No thumbnail found'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                disabled={extracted.length === 0}
                onClick={() => setStep(2)}
                rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
              >
                Next: Add Video Links
              </Button>
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="flex items-center gap-1.5 text-sm font-medium text-ink mb-1.5">
                <Link2 className="h-4 w-4 text-accent-text" aria-hidden="true" />
                Paste Video Links (1 line per episode)
              </label>
              <textarea
                rows={8}
                value={rawLinks}
                onChange={(e) => setRawLinks(e.target.value)}
                placeholder={
                  'https://ravok.buzz/video/...\nhttps://ravok.buzz/video/...'
                }
                className="w-full rounded-[16px] glass-surface p-3 font-mono text-xs text-ink"
              />
              <p className="mt-1 text-xs text-ink-muted">
                Matched {Math.min(extracted.length, parsedUrls.length)} of{' '}
                {extracted.length} extracted episodes.
              </p>
            </div>

            {parsedUrls.length > 0 && (
              <div className="max-h-52 divide-y divide-ink/10 overflow-y-auto rounded-2xl glass-surface p-3">
                {extracted.slice(0, parsedUrls.length).map((ep, idx) => (
                  <div
                    key={ep.episodeNumber}
                    className="py-2 text-xs"
                  >
                    <p className="truncate font-bold text-ink">
                      S{seasonNumber}E{ep.episodeNumber}: {ep.title}
                    </p>
                    <p className="truncate font-mono text-[10px] text-ink-muted">
                      {parsedUrls[idx]}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-between gap-2 pt-2">
              <Button
                variant="secondary"
                onClick={() => setStep(1)}
                disabled={saving}
                leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              >
                Back
              </Button>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={onClose} disabled={saving}>
                  Cancel
                </Button>
                <Button
                  loading={saving}
                  disabled={parsedUrls.length === 0}
                  onClick={() => void handleSaveAll()}
                >
                  Save {Math.min(extracted.length, parsedUrls.length)} Episodes
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
