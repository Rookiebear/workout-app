// スーパーセット：単関節種目を2つずつ組み、交互に行って休憩をまとめる
import { primaryMuscles } from './availability'
import { working } from './progression'
import type { Exercise, PlanItem, SessionEntry } from './types'

type Pairable = Pick<PlanItem, 'exerciseId' | 'supersetWith'>

/** 相手が一覧にいないペアを解除する */
export function cleanPairs<T extends Pairable>(items: T[]): T[] {
  const ids = new Set(items.map((i) => i.exerciseId))
  return items.map((it) => {
    if (!it.supersetWith) return it
    const partner = items.find((p) => p.exerciseId === it.supersetWith)
    const mutual = ids.has(it.supersetWith) && partner?.supersetWith === it.exerciseId
    if (mutual) return it
    const { supersetWith: _drop, ...rest } = it
    return rest as T
  })
}

/**
 * 単関節種目どうしで、主働筋が重ならないものを前から順に2つずつ組む。
 * 組んだ相手はすぐ後ろに並べる。すでに組んであるペアはそのまま残す
 */
export function pairSupersets<T extends Pairable>(items: T[], exMap: Map<string, Exercise>): T[] {
  const list = cleanPairs(items).map((it) => ({ ...it }))
  const isIso = (it: T) => exMap.get(it.exerciseId)?.type === 'isolation'
  const prim = (it: T) => {
    const ex = exMap.get(it.exerciseId)
    return ex ? primaryMuscles(ex) : []
  }
  for (let i = 0; i < list.length; i++) {
    const a = list[i]
    if (a.supersetWith || !isIso(a)) continue
    const pa = prim(a)
    const j = list.findIndex((b, k) => k > i && !b.supersetWith && isIso(b) && !prim(b).some((m) => pa.includes(m)))
    if (j < 0) continue
    a.supersetWith = list[j].exerciseId
    list[j].supersetWith = a.exerciseId
  }
  // 相手を隣に並べる（先に出てくる方の位置に寄せる）
  const out: T[] = []
  const placed = new Set<string>()
  for (const it of list) {
    if (placed.has(it.exerciseId)) continue
    out.push(it)
    placed.add(it.exerciseId)
    if (it.supersetWith) {
      const partner = list.find((p) => p.exerciseId === it.supersetWith)
      if (partner && !placed.has(partner.exerciseId)) {
        out.push(partner)
        placed.add(partner.exerciseId)
      }
    }
  }
  return out
}

/** ペアを外す（スーパーセットを使わない設定のとき） */
export function unpair<T extends Pairable>(items: T[]): T[] {
  return items.map((it) => {
    if (!it.supersetWith) return it
    const { supersetWith: _drop, ...rest } = it
    return rest as T
  })
}

export interface NextStep {
  /** 休憩タイマーを始めるか */
  rest: boolean
  /** 次に表示する種目の位置 */
  goTo?: number
}

/**
 * スーパーセットで本番セットを記録した直後の動き。
 * 相手が残っていて相手の方が少なければ、休憩なしで相手へ。
 * 1ラウンド終わったら休憩し、少ない方（同数なら先に並ぶ方）へ
 */
export function nextAfterRecord(entries: SessionEntry[], index: number): NextStep {
  const me = entries[index]
  const pi = me?.supersetWith ? entries.findIndex((e) => e.exerciseId === me.supersetWith) : -1
  if (!me || pi < 0) return { rest: true }
  const partner = entries[pi]
  const myDone = working(me.sets).length
  const partnerDone = working(partner.sets).length
  const myLeft = me.plannedSets - myDone
  const partnerLeft = partner.plannedSets - partnerDone
  if (partnerLeft > 0 && partnerDone < myDone) return { rest: false, goTo: pi }
  if (myLeft <= 0 && partnerLeft <= 0) return { rest: true }
  if (myLeft <= 0) return { rest: true, goTo: pi }
  if (partnerLeft <= 0) return { rest: true, goTo: index }
  if (partnerDone < myDone) return { rest: true, goTo: pi }
  if (myDone < partnerDone) return { rest: true, goTo: index }
  return { rest: true, goTo: Math.min(index, pi) }
}
