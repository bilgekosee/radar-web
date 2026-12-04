import { parseLine } from './parser'
import type { Recording } from './recording'
import type { ScanSource, ScanSourceHandlers } from './types'

export interface ReplayOptions {
  speed?: number
  loop?: boolean
  /** Clock and timer, injectable for tests. */
  now?: () => number
  setTimer?: (fn: () => void, ms: number) => unknown
  clearTimer?: (handle: unknown) => void
}

/** Plays a Recording back through the same parser, with its original timing. */
export class ReplaySource implements ScanSource {
  readonly label = 'Replay'
  private readonly rec: Recording
  private readonly speed: number
  private readonly loop: boolean
  private readonly now: () => number
  private readonly setTimer: (fn: () => void, ms: number) => unknown
  private readonly clearTimer: (handle: unknown) => void
  private timer: unknown = null
  private index = 0
  private startedAt = 0

  constructor(rec: Recording, opts: ReplayOptions = {}) {
    this.rec = rec
    this.speed = opts.speed && opts.speed > 0 ? opts.speed : 1
    this.loop = opts.loop ?? false
    this.now = opts.now ?? (() => performance.now())
    this.setTimer = opts.setTimer ?? ((fn, ms) => setTimeout(fn, ms))
    this.clearTimer = opts.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>))
  }

  /** 0..1, how far through the recording playback is. */
  get progress(): number {
    return this.rec.lines.length ? this.index / this.rec.lines.length : 1
  }

  async start({ onReading, onStatus, onLine }: ScanSourceHandlers): Promise<void> {
    const { lines, config } = this.rec
    if (lines.length === 0) {
      onStatus({ kind: 'idle' })
      return
    }

    this.index = 0
    this.startedAt = this.now()
    onStatus({ kind: 'running' })

    const tick = () => {
      const elapsed = (this.now() - this.startedAt) * this.speed
      while (this.index < lines.length && lines[this.index][0] <= elapsed) {
        const line = lines[this.index][1]
        onLine?.(line)
        const reading = parseLine(line, config, this.now())
        if (reading) onReading(reading)
        this.index++
      }

      if (this.index >= lines.length) {
        if (!this.loop) {
          this.timer = null
          onStatus({ kind: 'idle' })
          return
        }
        this.index = 0
        this.startedAt = this.now()
      }

      const wait = Math.max(0, (lines[this.index][0] - (this.now() - this.startedAt) * this.speed) / this.speed)
      this.timer = this.setTimer(tick, wait)
    }
    tick()
  }

  async stop(): Promise<void> {
    if (this.timer !== null) this.clearTimer(this.timer)
    this.timer = null
  }
}
