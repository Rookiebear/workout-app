// 種目の動きを見せる画像。組み込み種目は free-exercise-db（パブリックドメイン）の
// 開始・終了の2枚を交互に表示する。種目ごとに好きな画像・GIFのURLも指定できる
import mediaMap from '../../data/exercise-media.json'
import type { Exercise } from './types'

export const MEDIA_BASE = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/exercises'
/** 画像を入れておくキャッシュの名前（Service Worker と共通） */
export const MEDIA_CACHE = 'exercise-media'
export const MEDIA_CREDIT = '画像：free-exercise-db（パブリックドメイン）'

export type Media =
  | { kind: 'frames'; urls: string[]; credit: string }
  | { kind: 'url'; url: string }

const MAP = mediaMap as Record<string, string>

export function isHttpUrl(v: string): boolean {
  return /^https?:\/\/\S+$/i.test(v.trim())
}

/** その種目で見せる画像。なければ undefined */
export function mediaFor(ex: Pick<Exercise, 'id' | 'mediaUrl'>, map: Record<string, string> = MAP): Media | undefined {
  if (ex.mediaUrl && isHttpUrl(ex.mediaUrl)) return { kind: 'url', url: ex.mediaUrl.trim() }
  const id = map[ex.id]
  if (!id) return undefined
  const base = `${MEDIA_BASE}/${encodeURIComponent(id)}`
  return { kind: 'frames', urls: [`${base}/0.jpg`, `${base}/1.jpg`], credit: MEDIA_CREDIT }
}

/** まとめて保存するときの全URL（重複なし） */
export function allMediaUrls(exercises: Pick<Exercise, 'id' | 'mediaUrl'>[], map: Record<string, string> = MAP): string[] {
  const urls = exercises.flatMap((ex) => {
    const m = mediaFor(ex, map)
    return !m ? [] : m.kind === 'url' ? [m.url] : m.urls
  })
  return [...new Set(urls)]
}
