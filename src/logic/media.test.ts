import { describe, expect, it } from 'vitest'
import exercisesJson from '../../data/exercises.json'
import mediaMap from '../../data/exercise-media.json'
import { allMediaUrls, mediaFor, MEDIA_BASE } from './media'
import type { Exercise } from './types'

const exercises = exercisesJson as Exercise[]

describe('種目の動きの画像', () => {
  it('組み込み種目は開始・終了の2枚', () => {
    expect(mediaFor({ id: 'smith_squat' })).toEqual({
      kind: 'frames',
      urls: [`${MEDIA_BASE}/Smith_Machine_Squat/0.jpg`, `${MEDIA_BASE}/Smith_Machine_Squat/1.jpg`],
      credit: expect.any(String),
    })
  })

  it('URLを指定した種目はそれを優先する', () => {
    expect(mediaFor({ id: 'smith_squat', mediaUrl: ' https://example.com/squat.gif ' })).toEqual({ kind: 'url', url: 'https://example.com/squat.gif' })
  })

  it('URLでない値や対応のない種目は表示しない', () => {
    expect(mediaFor({ id: 'smith_squat', mediaUrl: 'javascript:alert(1)' })?.kind).toBe('frames')
    expect(mediaFor({ id: 'custom_x' })).toBeUndefined()
  })

  it('対応表はすべて種目マスタにある種目を指す', () => {
    const ids = new Set(exercises.map((e) => e.id))
    for (const k of Object.keys(mediaMap)) expect(ids.has(k), k).toBe(true)
  })

  it('まとめて保存するURLは重複しない', () => {
    const urls = allMediaUrls(exercises)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls.length).toBe(Object.keys(mediaMap).length * 2)
  })
})
