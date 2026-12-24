#!/usr/bin/env node
// Weat's sounds, checked against their list, public/assets/sounds/sounds.json: npm run sounds [-- --from <folder>]
//
// It says which files are missing, which the list has not got, and which are not as the list's rules have them; and
// writes README.md beside the list from it, for whoever makes them. With --from, the sounds in that folder (laid out as
// the list is; mp3, wav, ogg, flac, m4a, aac or opus) are first put in the place of those of the same name. More or fewer takes
// than there were (-1, -2 and on), and the first file of one that was wanted, are written into the list. (A wanted one the
// code plays already: it is heard as soon as its file is there.) ffmpeg does the reading.

import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, relative } from 'node:path'
import { boundsOf, hzOf, levelOf, roundOf } from '../src/weat/take.ts'

const HOME = new URL('../public/assets/sounds/', import.meta.url).pathname
const LIST = join(HOME, 'sounds.json')
const RATE = 44100
const KINDS = ['.mp3', '.wav', '.ogg', '.flac', '.m4a', '.aac', '.opus']
const list = JSON.parse(readFileSync(LIST, 'utf8'))

const run = (bin, args) => {
  const r = spawnSync(bin, args, { maxBuffer: 1 << 30 })
  if (r.error) throw new Error(`${bin}：${r.error.message}`)
  return { isGood: !r.status, out: r.stdout, why: `${r.stderr}`.trim() }
}
const soundsIn = (folder) => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && KINDS.includes(extname(f.name).toLowerCase())).map((f) => relative(folder, join(f.parentPath, f.name)).replaceAll('\\', '/'))
const filesOf = (id, n = 1) => (n > 1 ? Array.from({ length: n }, (_, i) => `${id}-${i + 1}.mp3`) : [`${id}.mp3`])
/** What a file is of: by its whole name, or without the number at its end. */
const idOf = (stem) => [stem, stem.replace(/-\d+$/, '')].find((id) => list.sounds[id] || list.wanted[id])
const hashOf = (file) => run('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a', '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', '-']).out

function decoded(file) {
  const { isGood, out, why } = run('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a', '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', '-'])
  return isGood && out.length ? new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + (out.length & ~3))) : why || '没有声音'
}

const from = process.argv.includes('--from') && process.argv[process.argv.indexOf('--from') + 1]
if (from) {
  const taken = new Map()
  const unknown = []
  // (One name in two kinds, a wav beside its mp3: the one written last.)
  const last = new Map()
  for (const f of soundsIn(from)) {
    const stem = f.slice(0, -extname(f).length), at = statSync(join(from, f)).mtimeMs
    if (!last.has(stem) || last.get(stem).at < at) last.set(stem, { f, at })
  }
  for (const { f } of last.values()) {
    const stem = f.slice(0, -extname(f).length)
    const id = idOf(stem)
    if (id) taken.set(id, [...(taken.get(id) ?? []), { f, n: stem === id ? 0 : Number(stem.slice(id.length + 1)) }])
    else unknown.push(f)
  }
  let changed = 0
  for (const [id, all] of taken) {
    all.sort((a, b) => a.n - b.n)
    const was = list.sounds[id]
    const isSame = was && all.length === (was.variants ?? 1) && all.every(({ f }, i) => {
      const there = join(HOME, filesOf(id, all.length)[i])
      return existsSync(there) && (readFileSync(there).equals(readFileSync(join(from, f))) || hashOf(there).equals(hashOf(join(from, f))))
    })
    if (isSame) continue
    const spoilt = all.filter(({ f }) => typeof decoded(join(from, f)) === 'string')
    if (spoilt.length) {
      console.log(`无法读取，未替换：${spoilt.map(({ f }) => f).join('、')}`)
      continue
    }
    // (Made first, then put there: the folder may be the very one they lie in.)
    const made = all.map(({ f }, i) => {
      const to = join(HOME, `.new-${i}.mp3`)
      if (extname(f).toLowerCase() === '.mp3') return copyFileSync(join(from, f), to), to
      const r = run('ffmpeg', ['-v', 'error', '-y', '-i', join(from, f), '-map', '0:a', '-map_metadata', '-1', '-ac', '1', '-ar', `${RATE}`, '-codec:a', 'libmp3lame', '-b:a', '128k', to])
      if (!r.isGood) throw new Error(`${f}：${r.why}`)
      return to
    })
    for (const old of was ? filesOf(id, was.variants) : []) rmSync(join(HOME, old), { force: true })
    mkdirSync(dirname(join(HOME, id)), { recursive: true })
    filesOf(id, all.length).forEach((name, i) => (copyFileSync(made[i], join(HOME, name)), rmSync(made[i])))
    const { variants: _, words: __, ...rest } = was ?? { seconds: 0, ...(id.endsWith('-loop') && { loop: true }), level: 0.2, ...list.wanted[id] }
    // (Another sound than the one judged: it is yet to be heard. `level` stays: it is played as loud as what was there.)
    list.sounds[id] = { ...(all.length > 1 && { variants: all.length }), ...rest, verdict: 'unheard' }
    const takes = all.map((_, i) => decoded(join(HOME, filesOf(id, all.length)[i])))
    list.sounds[id].seconds = +Math.max(...takes.map((x) => (list.sounds[id].loop ? roundOf(x, RATE, list.sounds[id].whole).length : ((b) => b[1] - b[0])(boundsOf(x, RATE))) / RATE)).toFixed(2)
    delete list.wanted[id]
    changed++
    console.log(`已替换 ${id}（${all.length} 个文件）`)
  }
  if (unknown.length) console.log(`清单中没有，未放入：${unknown.join('、')}`)
  console.log(`共替换 ${changed} 项`)
  writeFileSync(LIST, `${JSON.stringify(list, null, 1)}\n`)
}

const wrong = []
const odd = []
const there = new Set(soundsIn(HOME))
let count = 0
for (const [id, s] of Object.entries(list.sounds)) {
  const levels = []
  for (const file of filesOf(id, s.variants)) {
    if (!there.delete(file)) {
      wrong.push(`缺少：${file}`)
      continue
    }
    count++
    const x = decoded(join(HOME, file))
    if (typeof x === 'string') {
      wrong.push(`无法读取：${file}（${x}）`)
      continue
    }
    const [a, b] = boundsOf(x, RATE)
    if (b - a < 2) {
      wrong.push(`没有声音：${file}`)
      continue
    }
    const heard = x.subarray(a, b)
    // (The first of it that is more than a tenth of its loudest.)
    const peak = heard.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    const s0 = (a + heard.findIndex((v) => Math.abs(v) > peak * 0.05)) / RATE
    if (peak > 0.999) odd.push(`削波：${file}`)
    if (!s.loop && s0 > 0.08) odd.push(`开头有 ${Math.round(s0 * 1000)} 毫秒静音或过弱：${file}`)
    if (!s.loop && b === x.length && levelOf(x.subarray(Math.max(0, b - 220)), RATE) > levelOf(heard, RATE) * 0.3) odd.push(`结尾硬切：${file}`)
    const probe = JSON.parse(`${run('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name,sample_rate,channels', '-of', 'json', join(HOME, file)]).out}`).streams[0]
    if (probe.codec_name !== 'mp3') odd.push(`实为 ${probe.codec_name}，应为 mp3：${file}`)
    if (Number(probe.sample_rate) < 44100) odd.push(`采样率为 ${probe.sample_rate}，应为 44100：${file}`)
    const round = s.loop ? roundOf(x, RATE, s.whole) : null
    if (s.whole && round !== x) odd.push(`整段循环，长度应为 ${s.whole} 秒：${file}`)
    levels.push(levelOf(round ?? heard, RATE, s.loop))
    if (s.loop && round.length / RATE < 1.5) odd.push(`循环过短（${(round.length / RATE).toFixed(1)} 秒）：${file}`)
    if (s.hz && s.verdict !== 'confirmed' && !hzOf(round, RATE, s.hz)) odd.push(`无法测出转速，将按 ${s.hz} Hz 播放：${file}`)
  }
  if (levels.length > 1 && s.verdict !== 'confirmed' && Math.max(...levels) > Math.min(...levels) * 2.5) odd.push(`各变体响度相差过大：${id}`)
}
for (const file of there) wrong.push(`清单中没有：${file}`)

// ── README.md ──
const VERDICTS = { confirmed: '已确认', redo: '需重做', unheard: '未评' }
const cell = (s) => `${s ?? ''}`.replaceAll('|', '\\|')
const own = Object.entries(list.sounds)
const names = (id, { variants: n }) => (n > 1 ? `\`${id}-1.mp3\` 至 \`-${n}.mp3\`` : `\`${id}.mp3\``)
const row = ([id, s]) => `| ${names(id, s)} | ${cell(s.when)} | ${cell([s.sound, s.hz && `引擎点火或电动机频率约 ${s.hz} Hz（可有出入，游戏会自行测定）`, s.note].filter(Boolean).join('。'))} | ${s.seconds} 秒 | ${s.loop ? '是' : '否'} | ${s.variants ?? 1} | ${VERDICTS[s.verdict]}${s.words ? `：「${cell(s.words)}」` : ''} |`
const HEAD = '| 文件 | 何时播放 | 应是怎样的声音 | 目前时长 | 循环 | 变体数 | 状态与意见 |\n|---|---|---|---|---|---|---|'
const active = own.filter(([, s]) => !s.isPaused)
const missing = Object.keys(list.wanted).length ? `
# 尚缺的声音

以下声音已在游戏中接入，尚无文件，因此暂不播放。文件放入对应目录后即可听到；标有变体数的，文件名以 \`-1\`、\`-2\` 连续编号。

| 文件 | 何时播放 | 应是怎样的声音 |
|---|---|---|
${Object.entries(list.wanted).map(([id, w]) => `| \`${id}.mp3\` | ${cell(w.when)} | ${cell(w.sound)} |`).join('\n')}
` : ''
const text = `# Weat 音效清单

本文件由 \`sounds.json\` 生成（\`npm run sounds\`），请勿直接修改。共 ${own.length} 项声音，${count} 个文件；其中 ${own.length - active.length} 项属于已暂停的建造功能，暂不需要制作。

## 通用要求

${list.rules.map((r, i) => `${i + 1}. ${r}`).join('\n')}

## 替换方法

1. 制作同名文件，放在同名的子目录中。优先 MP3；也可提供 WAV、FLAC、OGG 或 M4A，由命令转换。
2. 变体数可以增减：文件名以 \`-1\`、\`-2\` 连续编号即可，请一次提供全部变体。
3. 在项目目录中运行 \`npm run sounds -- --from <新文件所在目录>\`，内容有变化的声音会被替换，并立即核对。
4. 时长、音量、循环的起止点与引擎转速均由游戏从文件中测定，不必修改代码。

仅核对而不替换时，运行 \`npm run sounds\`。

## 制作次序

1. 「需重做」的 ${active.filter(([, s]) => s.verdict === 'redo').length} 项（见下表）。
2. 「未评」的 ${active.filter(([, s]) => s.verdict === 'unheard').length} 项，主要为枪械。
3. 文末「尚缺的声音」。
4. 「已确认」的声音可不更换。

## 需重做

${HEAD}
${active.filter(([, s]) => s.verdict === 'redo').map(row).join('\n')}

# 全部声音

${Object.entries(list.folders).map(([folder, title]) => `## ${title}（\`${folder}/\`）\n\n${HEAD}\n${own.filter(([id]) => id.startsWith(`${folder}/`)).map(row).join('\n')}`).join('\n\n')}
${missing}`
writeFileSync(join(HOME, 'README.md'), text)

console.log(`${own.length} 项声音，${count} 个文件`)
if (odd.length) console.log(`\n请留意（不影响播放）：\n  ${odd.join('\n  ')}`)
if (wrong.length) console.log(`\n须处理：\n  ${wrong.join('\n  ')}`)
else console.log('\n没有缺失或多余的文件')
process.exitCode = wrong.length ? 1 : 0
