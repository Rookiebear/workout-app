import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import exercisesJson from '../../data/exercises.json'
import { defaultSettings } from '../config/defaults'
import { makeBackup, parseBackup } from './backup'
import type { Exercise } from './types'

const exercises = exercisesJson as Exercise[]

describe('同梱の動きの画像', () => {
  it('画像の指定がある種目は、開始と終了の2枚がJPEGで揃っている', () => {
    for (const ex of exercises.filter((e) => e.media)) {
      for (const frame of [0, 1]) {
        const path = `public/media/${ex.id}/${frame}.jpg`
        expect(existsSync(path), path).toBe(true)
        const head = readFileSync(path).subarray(0, 2)
        expect([head[0], head[1]], path).toEqual([0xff, 0xd8])
      }
    }
  })

  it('ほとんどの種目に画像がある', () => {
    expect(exercises.filter((e) => e.media).length).toBeGreaterThanOrEqual(exercises.length - 2)
  })

  it('出典とライセンスを同梱している', () => {
    const credits = readFileSync('public/media/CREDITS.txt', 'utf8')
    expect(credits).toContain('The Unlicense')
    for (const ex of exercises.filter((e) => e.media)) expect(credits).toContain(ex.id)
  })
})

describe('自分で追加したメディアのバックアップ', () => {
  const base = { settings: [defaultSettings()], exercises: [], plans: [], sessions: [], pains: [], bodyMetrics: [] }

  it('書き出したメディアを読み戻せる', () => {
    const media = [{ exerciseId: 'db_curl', type: 'image/gif', name: 'curl.gif', addedAt: 1, data: 'R0lGODlh' }]
    const back = parseBackup(JSON.stringify(makeBackup({ ...base, media }, 'x')))
    expect(back.media).toEqual(media)
  })

  it('メディアのない古いバックアップも読める。壊れた項目は捨てる', () => {
    expect(parseBackup(JSON.stringify(makeBackup(base, 'x'))).media).toEqual([])
    const broken = makeBackup({ ...base, media: [{ exerciseId: 'x' } as never] }, 'x')
    expect(parseBackup(JSON.stringify(broken)).media).toEqual([])
  })
})
