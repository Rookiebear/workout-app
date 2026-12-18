import { describe, expect, it } from 'vitest'
import exercisesJson from '../../data/exercises.json'
import { defaultSettings } from '../config/defaults'
import { estimateSeconds, trimToBudget } from './budget'
import { generatePlan, makeItem, weeklyTally } from './generator'
import { cleanPairs, nextAfterRecord, pairSupersets, unpair } from './superset'
import type { Exercise, PlanItem, SessionEntry, Settings } from './types'

const exercises = exercisesJson as Exercise[]
const exMap = new Map(exercises.map((e) => [e.id, e]))
const params = defaultSettings().modeParams.hypertrophy
const item = (id: string, sets?: number): PlanItem => makeItem(exMap.get(id)!, 'hypertrophy', params, sets)

describe('スーパーセットの組み合わせ', () => {
  it('単関節種目どうしで、主働筋が重ならないものを2つずつ組み、相手を隣に並べる', () => {
    const items = [item('smith_bench_press'), item('db_curl'), item('db_hammer_curl'), item('db_skull_crusher'), item('db_lateral_raise')]
    const r = pairSupersets(items, exMap)
    expect(r.map((i) => i.exerciseId)).toEqual(['smith_bench_press', 'db_curl', 'db_skull_crusher', 'db_hammer_curl', 'db_lateral_raise'])
    expect(r[0].supersetWith).toBeUndefined()
    expect(r[1].supersetWith).toBe('db_skull_crusher')
    expect(r[2].supersetWith).toBe('db_curl')
    // 二頭どうしは組まない
    expect(r[3].supersetWith).toBe('db_lateral_raise')
  })

  it('多関節種目は組まない', () => {
    const r = pairSupersets([item('smith_bench_press'), item('machine_seated_row')], exMap)
    expect(r.every((i) => !i.supersetWith)).toBe(true)
  })

  it('相手がいなくなったペアは解除する', () => {
    const paired = pairSupersets([item('db_curl'), item('db_skull_crusher')], exMap)
    expect(cleanPairs([paired[0]])[0].supersetWith).toBeUndefined()
    expect(unpair(paired).every((i) => !i.supersetWith)).toBe(true)
  })
})

describe('時間の見積もり', () => {
  it('ペアは休憩をまとめるので短くなる', () => {
    const separate = [item('db_curl'), item('db_skull_crusher')]
    const paired = pairSupersets(separate, exMap)
    // 単独：(120 + 3×130) × 2 = 1020秒、ペア：2×120 + 3×(80 + 90) = 750秒
    expect(estimateSeconds(separate) - estimateSeconds(paired)).toBe(270)
  })

  it('セット数が違うときは、余りのセットを単独で数える', () => {
    const paired = pairSupersets([item('db_curl', 3), item('db_skull_crusher', 2)], exMap)
    expect(estimateSeconds(paired)).toBe(8 * 60 + 2 * 120 + 2 * (80 + 90) + 1 * (40 + 90))
  })
})

describe('削減との組み合わせ', () => {
  const upper = () => [
    item('smith_bench_press'),
    item('machine_lat_pulldown'),
    item('db_lateral_raise'),
    item('db_curl'),
    item('db_skull_crusher'),
    item('machine_rear_delt'),
  ]

  it('同じ持ち時間でも、スーパーセットありの方が単関節種目が多く残る', () => {
    const plain = trimToBudget(upper(), 50, exMap)
    const paired = trimToBudget(pairSupersets(upper(), exMap), 50, exMap, { supersets: true })
    const iso = (items: PlanItem[]) => items.filter((i) => exMap.get(i.exerciseId)!.type === 'isolation').reduce((n, i) => n + i.sets, 0)
    expect(iso(paired.items)).toBeGreaterThan(iso(plain.items))
    expect(estimateSeconds(paired.items) / 60).toBeLessThanOrEqual(50)
  })

  it('種目を外したら、残った単関節種目で組み直す', () => {
    const r = trimToBudget(pairSupersets(upper(), exMap), 40, exMap, { supersets: true })
    for (const it of r.items) {
      if (!it.supersetWith) continue
      expect(r.items.find((p) => p.exerciseId === it.supersetWith)?.supersetWith).toBe(it.exerciseId)
    }
  })

  it('週4日・60分のメニューで、週のセット数の合計が増える', () => {
    const base: Settings = { ...defaultSettings(), onboarded: true, weekdays: [1, 2, 4, 5], dayBudgets: { 1: 60, 2: 60, 4: 60, 5: 60 } }
    const total = (s: Settings) => [...weeklyTally(generatePlan({ exercises, settings: s, today: '2026-12-18' }), exMap).values()].reduce((a, b) => a + b, 0)
    expect(total({ ...base, useSupersets: true })).toBeGreaterThan(total({ ...base, useSupersets: false }))
  })
})

describe('セッションでの次の動き', () => {
  const entry = (id: string, partner: string, done: number, planned = 3): SessionEntry => ({
    exerciseId: id,
    role: 'accessory',
    repMin: 10,
    repMax: 15,
    targetRir: [1, 2],
    restSec: 90,
    plannedSets: planned,
    warmupSets: 0,
    supersetWith: partner,
    sets: Array.from({ length: done }, () => ({ weight: 10, reps: 12, isWarmup: false })),
  })

  it('相手の方が少なければ、休憩なしで相手へ', () => {
    expect(nextAfterRecord([entry('a', 'b', 1), entry('b', 'a', 0)], 0)).toEqual({ rest: false, goTo: 1 })
  })

  it('1ラウンド終わったら休憩して、先に並ぶ方へ', () => {
    expect(nextAfterRecord([entry('a', 'b', 1), entry('b', 'a', 1)], 1)).toEqual({ rest: true, goTo: 0 })
  })

  it('相手が終わっていれば、休憩して自分の残りを続ける', () => {
    expect(nextAfterRecord([entry('a', 'b', 1), entry('b', 'a', 2, 2)], 0)).toEqual({ rest: true, goTo: 0 })
  })

  it('自分が終わっていて相手が残っていれば、休憩して相手へ', () => {
    expect(nextAfterRecord([entry('a', 'b', 2, 2), entry('b', 'a', 2, 3)], 0)).toEqual({ rest: true, goTo: 1 })
  })

  it('両方終わったら休憩だけ', () => {
    expect(nextAfterRecord([entry('a', 'b', 3), entry('b', 'a', 3)], 1)).toEqual({ rest: true })
  })

  it('ペアでなければ休憩だけ', () => {
    const solo = { ...entry('a', 'b', 1), supersetWith: undefined }
    expect(nextAfterRecord([solo], 0)).toEqual({ rest: true })
  })
})
