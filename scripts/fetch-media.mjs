// 種目の動きの画像を free-exercise-db（The Unlicense／パブリックドメイン）から取り込む。
// data/exercises.json の "media" に書いた画像集の種目IDごとに、開始と終了の2枚を
// public/media/<自分の種目ID>/0.jpg・1.jpg に保存する。オフラインで見られるようリポジトリに同梱する。
//
//   node scripts/fetch-media.mjs          足りない画像だけ取得
//   node scripts/fetch-media.mjs --force  すべて取り直す
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { get } from 'node:https'

const SOURCE = 'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises'
const force = process.argv.includes('--force')
const exercises = JSON.parse(readFileSync('data/exercises.json', 'utf8'))

function download(url) {
  return new Promise((resolve, reject) => {
    get(url, (res) => {
      if (res.statusCode !== 200) {
        res.resume()
        reject(new Error(`${res.statusCode} ${url}`))
        return
      }
      const chunks = []
      res.on('data', (c) => chunks.push(c))
      res.on('end', () => resolve(Buffer.concat(chunks)))
    }).on('error', reject)
  })
}

let fetched = 0
let bytes = 0
const failed = []
for (const ex of exercises) {
  if (!ex.media) continue
  const dir = `public/media/${ex.id}`
  mkdirSync(dir, { recursive: true })
  for (const frame of [0, 1]) {
    const out = `${dir}/${frame}.jpg`
    if (!force && existsSync(out)) continue
    try {
      const buf = await download(`${SOURCE}/${ex.media}/${frame}.jpg`)
      // JPEG の先頭（FF D8）だけを受け付ける。画像以外は保存しない
      if (buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error(`JPEGではありません: ${ex.media}/${frame}.jpg`)
      writeFileSync(out, buf)
      fetched++
      bytes += buf.length
    } catch (e) {
      failed.push(`${ex.id}: ${e.message}`)
    }
  }
}

writeFileSync(
  'public/media/CREDITS.txt',
  [
    '種目の画像は free-exercise-db（https://github.com/yuhonas/free-exercise-db）のものです。',
    'ライセンス：The Unlicense（パブリックドメイン相当）',
    '',
    ...exercises.filter((e) => e.media).map((e) => `${e.id}\t${e.media}`),
    '',
  ].join('\n'),
)

console.log(`取得 ${fetched} 枚（${Math.round(bytes / 1024)} KB）`)
if (failed.length) {
  console.log(`失敗 ${failed.length} 件`)
  for (const f of failed) console.log('  ' + f)
  process.exitCode = 1
}
