import { useEffect, useMemo, useState } from 'react'
import { Button, Modal } from './ui'

interface AvatarCropModalProps {
  file: File | null
  onCancel: () => void
  onConfirm: (croppedBlob: Blob, extension: string, contentType: string) => void
}

export function AvatarCropModal({
  file,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const [zoom, setZoom] = useState(1)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)
  const [processing, setProcessing] = useState(false)
  const [prevFile, setPrevFile] = useState<File | null>(file)

  if (file !== prevFile) {
    setPrevFile(file)
    setZoom(1)
    setOffsetX(0)
    setOffsetY(0)
  }

  const previewUrl = useMemo(() => (file ? URL.createObjectURL(file) : ''), [file])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  async function handleSaveCrop() {
    if (!previewUrl || !file) return
    setProcessing(true)
    try {
      const img = new Image()
      img.src = previewUrl
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve()
        img.onerror = () => reject(new Error('Failed to load image for cropping.'))
      })

      const size = 512
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas not supported.')

      const baseScale = Math.max(size / img.width, size / img.height)
      const scale = baseScale * zoom
      const drawWidth = img.width * scale
      const drawHeight = img.height * scale

      const maxPanX = Math.max(0, (drawWidth - size) / 2)
      const maxPanY = Math.max(0, (drawHeight - size) / 2)

      const dx = (size - drawWidth) / 2 + (offsetX / 100) * maxPanX
      const dy = (size - drawHeight) / 2 + (offsetY / 100) * maxPanY

      ctx.drawImage(img, dx, dy, drawWidth, drawHeight)

      const mime = file.type === 'image/png' ? 'image/png' : 'image/webp'
      const ext = mime === 'image/png' ? 'png' : 'webp'

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) resolve(result)
            else reject(new Error('Failed to encode cropped avatar.'))
          },
          mime,
          0.9,
        )
      })

      onConfirm(blob, ext, mime)
    } finally {
      setProcessing(false)
    }
  }

  return (
    <Modal
      open={Boolean(file)}
      onClose={() => !processing && onCancel()}
      title="Crop Avatar"
      description="Adjust zoom and position before uploading."
      size="sm"
    >
      <div className="space-y-4">
        <div className="mx-auto relative h-56 w-56 overflow-hidden rounded-full border-2 border-white bg-ink/10 shadow-md">
          {previewUrl && (
            <img
              src={previewUrl}
              alt="Avatar crop preview"
              style={{
                transform: `translate(${offsetX * 0.4}%, ${offsetY * 0.4}%) scale(${zoom})`,
              }}
              className="h-full w-full object-cover transition-transform duration-75"
            />
          )}
        </div>

        <div className="space-y-2.5 text-xs font-medium text-ink">
          <label className="block">
            Zoom ({zoom.toFixed(1)}x)
            <input
              type="range"
              min={1}
              max={3}
              step={0.1}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="mt-1 w-full accent-[var(--color-accent)]"
            />
          </label>
          <label className="block">
            Horizontal position
            <input
              type="range"
              min={-100}
              max={100}
              step={1}
              value={offsetX}
              onChange={(e) => setOffsetX(Number(e.target.value))}
              className="mt-1 w-full accent-[var(--color-accent)]"
            />
          </label>
          <label className="block">
            Vertical position
            <input
              type="range"
              min={-100}
              max={100}
              step={1}
              value={offsetY}
              onChange={(e) => setOffsetY(Number(e.target.value))}
              className="mt-1 w-full accent-[var(--color-accent)]"
            />
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onCancel} disabled={processing}>
            Cancel
          </Button>
          <Button onClick={() => void handleSaveCrop()} loading={processing}>
            Apply & Upload
          </Button>
        </div>
      </div>
    </Modal>
  )
}
