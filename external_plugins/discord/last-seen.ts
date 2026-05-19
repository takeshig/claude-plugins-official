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
