import type { ScanConfig } from './types'

export const RECORDING_FORMAT = 'radar-web-recording'
export const RECORDING_VERSION = 1

/**
 * A recorded session: the raw serial lines exactly as they arrived, each with
 * its time in ms since the recording started. Keeping raw lines (not parsed
 * readings) means a replay goes through the same parser as the live board.
 */
export interface Recording {
  format: typeof RECORDING_FORMAT
  version: typeof RECORDING_VERSION
  createdAt: string
  source: string
  config: ScanConfig
  lines: [number, string][]
}

export function durationMs(rec: Recording): number {
  return rec.lines.length ? rec.lines[rec.lines.length - 1][0] : 0
}

export class Recorder {
  private lines: [number, string][] = []
  private t0 = 0
  active = false

  start(): void {
    this.lines = []
    this.t0 = performance.now()
    this.active = true
  }

  add(line: string, t = performance.now()): void {
    if (this.active) this.lines.push([Math.round(t - this.t0), line])
  }

  get count(): number {
    return this.lines.length
  }

  stop(source: string, config: ScanConfig): Recording {
    this.active = false
    return {
      format: RECORDING_FORMAT,
      version: RECORDING_VERSION,
      createdAt: new Date().toISOString(),
      source,
      config,
      lines: this.lines,
    }
  }
}

export class RecordingError extends Error {}

/** Validate a parsed JSON value and return it as a Recording, or throw RecordingError. */
export function parseRecording(value: unknown): Recording {
  if (typeof value !== 'object' || value === null) throw new RecordingError('not an object')
  const v = value as Record<string, unknown>
  if (v.format !== RECORDING_FORMAT) throw new RecordingError('not a radar-web recording')
  if (v.version !== RECORDING_VERSION) throw new RecordingError(`unsupported version ${String(v.version)}`)
  if (!isScanConfig(v.config)) throw new RecordingError('invalid config')
  if (!Array.isArray(v.lines)) throw new RecordingError('missing lines')

  let last = 0
  for (const entry of v.lines) {
    if (
      !Array.isArray(entry) ||
      entry.length !== 2 ||
      typeof entry[0] !== 'number' ||
      typeof entry[1] !== 'string' ||
      !Number.isFinite(entry[0]) ||
      entry[0] < last
    ) {
      throw new RecordingError('invalid line entry')
    }
    last = entry[0]
  }

  return {
    format: RECORDING_FORMAT,
    version: RECORDING_VERSION,
    createdAt: typeof v.createdAt === 'string' ? v.createdAt : '',
    source: typeof v.source === 'string' ? v.source : '',
    config: v.config,
    lines: v.lines as [number, string][],
  }
}

function isScanConfig(c: unknown): c is ScanConfig {
  if (typeof c !== 'object' || c === null) return false
  const keys: (keyof ScanConfig)[] = ['angleMinDeg', 'angleMaxDeg', 'angleStepDeg', 'rangeMinCm', 'rangeMaxCm']
  return keys.every((k) => typeof (c as Record<string, unknown>)[k] === 'number')
}

export function recordingFileName(rec: Recording): string {
  const d = new Date(rec.createdAt || Date.now())
  const pad = (n: number) => String(n).padStart(2, '0')
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`
  return `radar-${stamp}.json`
}
