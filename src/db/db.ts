import Dexie, { type Table } from 'dexie'
import exercisesJson from '../../data/exercises.json'
import { defaultSettings } from '../config/defaults'
import { makeBackup, type BackupData, type BackupMedia } from '../logic/backup'
import { generatePlan } from '../logic/generator'
import type { BodyMetric, Exercise, Pain, Plan, Session, Settings, UserMedia } from '../logic/types'

class WorkoutDB extends Dexie {
  settings!: Table<Settings, string>
  exercises!: Table<Exercise, string>
  plans!: Table<Plan, number>
  sessions!: Table<Session, number>
  pains!: Table<Pain, number>
  bodyMetrics!: Table<BodyMetric, number>
  media!: Table<UserMedia, string>

  constructor() {
    super('workout-app')
    this.version(1).stores({
      settings: 'id',
      exercises: 'id, pattern',
      plans: '++id, createdAt',
      sessions: '++id, date, status',
      pains: '++id, joint, startDate',
      bodyMetrics: '++id, date',
    })
    // 自分で追加した動きのGIF・画像・動画（種目ごとに1つ）
    this.version(2).stores({ media: 'exerciseId' })
  }
}

export const db = new WorkoutDB()

const builtins = (exercisesJson as Exercise[]).map((e) => ({ ...e, builtin: true }))

/** Fill defaults on first run and add any new built-in exercises without touching edited ones */
export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', db.settings, db.exercises, async () => {
    if (!(await db.settings.get('main'))) await db.settings.put(defaultSettings())
    const have = new Set(await db.exercises.toCollection().primaryKeys())
    const missing = builtins.filter((e) => !have.has(e.id))
    if (missing.length) await db.exercises.bulkAdd(missing)
    // 前の版で取り込んだ組み込み種目に、同梱画像の指定だけを足す（ほかの編集は残す）
    for (const b of builtins) {
      if (!b.media || !have.has(b.id)) continue
      const cur = await db.exercises.get(b.id)
      if (cur && cur.builtin && !cur.media) await db.exercises.update(b.id, { media: b.media })
    }
  })
  // Ask the browser not to evict our data (Safari may clear unused sites)
  navigator.storage?.persist?.().catch(() => undefined)
}

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('main')) ?? defaultSettings()
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await getSettings()), ...patch, id: 'main' as const }
  await db.settings.put(next)
  return next
}

export async function currentPlan(): Promise<Plan | undefined> {
  return db.plans.orderBy('id').last()
}

export async function allExercises(): Promise<Exercise[]> {
  const list = await db.exercises.toArray()
  const order = new Map(builtins.map((e, i) => [e.id, i]))
  return list.sort((a, b) => (order.get(a.id) ?? 9999) - (order.get(b.id) ?? 9999))
}

/** Build a new weekly plan, preferring the exercises of the current one */
export async function regeneratePlan(today: string): Promise<Plan> {
  const [settings, exercises, previous, pains] = await Promise.all([getSettings(), allExercises(), currentPlan(), db.pains.toArray()])
  const plan = generatePlan({ exercises, settings, today, previous, pains })
  const id = await db.plans.add(plan)
  return { ...plan, id }
}

export async function savePlan(plan: Plan): Promise<void> {
  await db.plans.put(plan)
}

export async function activeSession(): Promise<Session | undefined> {
  return db.sessions.where('status').equals('active').first()
}

export async function exportAll(nowIso: string): Promise<string> {
  const data: BackupData = {
    settings: await db.settings.toArray(),
    exercises: await db.exercises.toArray(),
    plans: await db.plans.toArray(),
    sessions: await db.sessions.toArray(),
    pains: await db.pains.toArray(),
    bodyMetrics: await db.bodyMetrics.toArray(),
    media: await Promise.all((await db.media.toArray()).map(mediaToBackup)),
  }
  return JSON.stringify(makeBackup(data, nowIso), null, 2)
}

export async function importAll(data: BackupData): Promise<void> {
  const media = (data.media ?? []).map(mediaFromBackup)
  await db.transaction('rw', [db.settings, db.exercises, db.plans, db.sessions, db.pains, db.bodyMetrics, db.media], async () => {
    await Promise.all([db.settings, db.exercises, db.plans, db.sessions, db.pains, db.bodyMetrics, db.media].map((t) => t.clear()))
    await db.media.bulkPut(media)
    await db.settings.bulkPut(data.settings.length ? data.settings : [defaultSettings()])
    await db.exercises.bulkPut(data.exercises)
    await db.plans.bulkPut(data.plans)
    await db.sessions.bulkPut(data.sessions)
    await db.pains.bulkPut(data.pains)
    await db.bodyMetrics.bulkPut(data.bodyMetrics)
  })
  await ensureSeeded()
}

// ── 自分で追加した動きのメディア ─────────────────────────

/** 1種目あたりの上限。大きな動画で端末の保存容量を使い切らないように */
export const MEDIA_MAX_BYTES = 20 * 1024 * 1024

export async function saveUserMedia(exerciseId: string, file: File): Promise<void> {
  await db.media.put({ exerciseId, blob: file, type: file.type, name: file.name, addedAt: Date.now() })
}

export async function removeUserMedia(exerciseId: string): Promise<void> {
  await db.media.delete(exerciseId)
}

async function mediaToBackup(m: UserMedia): Promise<BackupMedia> {
  const buf = new Uint8Array(await m.blob.arrayBuffer())
  let bin = ''
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return { exerciseId: m.exerciseId, type: m.type, name: m.name, addedAt: m.addedAt, data: btoa(bin) }
}

function mediaFromBackup(m: BackupMedia): UserMedia {
  const bin = atob(m.data)
  const buf = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i)
  return { exerciseId: m.exerciseId, type: m.type, name: m.name, addedAt: m.addedAt, blob: new Blob([buf], { type: m.type }) }
}
