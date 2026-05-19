import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'

export type ChannelState = {
  last_seen_id: string
  last_seen_ts: string
}

export type LastSeen = {
  channels: Record<string, ChannelState>
}

export async function loadLastSeen(path: string): Promise<LastSeen> {
  try {
    const raw = await readFile(path, 'utf-8')
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      typeof parsed === 'object' &&
      'channels' in parsed &&
      parsed.channels !== null &&
      typeof parsed.channels === 'object' &&
      !Array.isArray(parsed.channels)
    ) {
      return parsed as LastSeen
    }
    process.stderr.write(`discord: last_seen.json schema mismatch, starting fresh\n`)
    return { channels: {} }
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      return { channels: {} }
    }
    process.stderr.write(`discord: last_seen.json read failed (code=${code ?? 'parse'}, ${(err as Error).message}), starting fresh\n`)
    return { channels: {} }
  }
}

export async function saveLastSeen(path: string, data: LastSeen): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(data, null, 2), 'utf-8')
}

export type DebouncedSaver = ((data: LastSeen) => void) & {
  flush: () => Promise<void>
}

export function createDebouncedSaver(path: string, delayMs: number): DebouncedSaver {
  let timer: ReturnType<typeof setTimeout> | null = null
  let pending: LastSeen | null = null
  let writing: Promise<void> | null = null

  const doWrite = async () => {
    if (!pending) return
    const data = pending
    pending = null
    timer = null
    writing = saveLastSeen(path, data).catch(err => {
      process.stderr.write(`discord: failed to save last_seen.json: ${err}\n`)
    })
    await writing
    writing = null
  }

  const fn = ((data: LastSeen) => {
    pending = data
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { void doWrite() }, delayMs)
  }) as DebouncedSaver

  fn.flush = async () => {
    // flush 中に saver() が呼ばれて新たな pending/timer が立つケースに備え、
    // 上限付きで catch-up する。
    for (let i = 0; i < 5; i++) {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      if (writing) await writing
      if (!pending) break
      await doWrite()
    }
  }

  return fn
}
