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
    return JSON.parse(raw) as LastSeen
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code
    if (code === 'ENOENT') {
      return { channels: {} }
    }
    throw err
  }
}

export async function saveLastSeen(path: string, data: LastSeen): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, JSON.stringify(data, null, 2), 'utf-8')
}
