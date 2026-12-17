// 種目の動きを見せる。自分で追加したGIF・画像・動画があればそれを、
// なければ同梱の2枚（開始と終了）を交互に切り替えてGIFのように見せる
import { useEffect, useMemo, useState } from 'preact/hooks'
import { db } from '../db/db'
import type { Exercise } from '../logic/types'
import { useLive } from './hooks'

const FRAME_MS = 900

const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export function bundledFrames(ex: Exercise): string[] | undefined {
  if (!ex.media) return undefined
  const base = `${import.meta.env.BASE_URL}media/${ex.id}`
  return [`${base}/0.jpg`, `${base}/1.jpg`]
}

export function Motion({ ex }: { ex: Exercise }) {
  const own = useLive(() => db.media.get(ex.id), [ex.id])
  const url = useMemo(() => (own ? URL.createObjectURL(own.blob) : undefined), [own])
  useEffect(() => () => url && URL.revokeObjectURL(url), [url])

  const frames = bundledFrames(ex)
  const [frame, setFrame] = useState(0)
  const [auto, setAuto] = useState(!reducedMotion())
  useEffect(() => {
    if (own || !frames || !auto) return
    const id = setInterval(() => setFrame((f) => 1 - f), FRAME_MS)
    return () => clearInterval(id)
  }, [own, ex.id, auto])

  if (own && url) {
    return (
      <figure class="motion">
        {own.type.startsWith('video/') ? (
          <video src={url} autoplay loop muted playsInline aria-label={`${ex.name}の動き`} />
        ) : (
          <img src={url} alt={`${ex.name}の動き`} />
        )}
        <figcaption class="mono">自分で追加した{own.type.startsWith('video/') ? '動画' : '画像'}</figcaption>
      </figure>
    )
  }

  if (!frames) return <p class="meta motion">動きの画像がありません。設定 → 種目マスタから自分で追加できます</p>
  return (
    <figure class="motion">
      <button
        type="button"
        class="motion-frames"
        aria-label={auto ? '動きを止める' : '動かす'}
        aria-pressed={!auto}
        onClick={() => setAuto((a) => !a)}
      >
        {frames.map((src, i) => (
          <img src={src} alt={i === 0 ? `${ex.name}の開始姿勢` : `${ex.name}の終了姿勢`} class={frame === i ? 'on' : ''} loading="lazy" decoding="async" />
        ))}
        <span class="motion-step mono">{frame === 0 ? '開始' : '終了'}</span>
      </button>
      <figcaption class="mono">
        画像：free-exercise-db（パブリックドメイン） · タップで{auto ? '止める' : '動かす'}
      </figcaption>
    </figure>
  )
}
