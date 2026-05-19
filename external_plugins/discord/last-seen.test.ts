import { describe, expect, test, beforeEach, afterEach } from 'bun:test'
import { mkdtemp, rm, writeFile, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadLastSeen, saveLastSeen, type LastSeen } from './last-seen'

let tmpDir: string
let lastSeenPath: string

beforeEach(async () => {
  tmpDir = await mkdtemp(join(tmpdir(), 'discord-last-seen-'))
  lastSeenPath = join(tmpDir, 'last_seen.json')
})

afterEach(async () => {
  await rm(tmpDir, { recursive: true, force: true })
})

describe('loadLastSeen', () => {
  test('ファイル不在時は空 channels を返す', async () => {
    const result = await loadLastSeen(lastSeenPath)
    expect(result).toEqual({ channels: {} })
  })

  test('既存 JSON を正しくロードする', async () => {
    const data: LastSeen = {
      channels: {
        '12345': { last_seen_id: '99999', last_seen_ts: '2026-05-19T00:00:00.000Z' },
      },
    }
    await writeFile(lastSeenPath, JSON.stringify(data))
    const result = await loadLastSeen(lastSeenPath)
    expect(result).toEqual(data)
  })
})

describe('saveLastSeen', () => {
  test('正しく JSON で書き込む', async () => {
    const data: LastSeen = {
      channels: {
        '12345': { last_seen_id: '99999', last_seen_ts: '2026-05-19T00:00:00.000Z' },
      },
    }
    await saveLastSeen(lastSeenPath, data)
    const written = JSON.parse(await readFile(lastSeenPath, 'utf-8'))
    expect(written).toEqual(data)
  })

  test('親ディレクトリが存在しない場合は作成する', async () => {
    const nestedPath = join(tmpDir, 'a', 'b', 'last_seen.json')
    const data: LastSeen = { channels: {} }
    await saveLastSeen(nestedPath, data)
    const written = JSON.parse(await readFile(nestedPath, 'utf-8'))
    expect(written).toEqual(data)
  })
})

describe('loadLastSeen 破損リカバリ', () => {
  test('不正な JSON の場合は空 channels を返す（warn ログを stderr に出す）', async () => {
    await writeFile(lastSeenPath, '{ this is not valid json')
    const result = await loadLastSeen(lastSeenPath)
    expect(result).toEqual({ channels: {} })
  })

  test('JSON だが期待スキーマでない場合も空 channels を返す', async () => {
    await writeFile(lastSeenPath, JSON.stringify({ wrong: 'shape' }))
    const result = await loadLastSeen(lastSeenPath)
    expect(result).toEqual({ channels: {} })
  })

  test('channels が object 以外の場合も空 channels を返す', async () => {
    await writeFile(lastSeenPath, JSON.stringify({ channels: 'not an object' }))
    const result = await loadLastSeen(lastSeenPath)
    expect(result).toEqual({ channels: {} })
  })
})
