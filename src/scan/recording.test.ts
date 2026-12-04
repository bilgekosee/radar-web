import { describe, expect, it } from 'vitest'
import { durationMs, parseRecording, Recorder, RecordingError, type Recording } from './recording'
import { ReplaySource } from './replaySource'
import { DEFAULT_SCAN_CONFIG as cfg, type Reading, type SourceStatus } from './types'

const rec = (lines: [number, string][]): Recording => ({
  format: 'radar-web-recording',
  version: 1,
  createdAt: '2026-12-04T10:00:00.000Z',
  source: 'serial',
  config: cfg,
  lines,
})

describe('Recorder', () => {
  it('stores lines with time relative to start, only while active', () => {
    const r = new Recorder()
    r.add('ignored', 0)
    r.start()
    const t0 = performance.now()
    r.add('0,10', t0 + 100)
    r.add('5,20', t0 + 250)
    const out = r.stop('mock', cfg)
    r.add('also ignored')
    expect(out.lines.map((l) => l[1])).toEqual(['0,10', '5,20'])
    expect(out.lines[1][0] - out.lines[0][0]).toBe(150)
    expect(out.format).toBe('radar-web-recording')
  })
})

describe('parseRecording', () => {
  it('round-trips through JSON', () => {
    const original = rec([
      [0, '0,10'],
      [100, '5,-1'],
    ])
    expect(parseRecording(JSON.parse(JSON.stringify(original)))).toEqual(original)
    expect(durationMs(original)).toBe(100)
  })

  it.each([
    ['null', null],
    ['wrong format', { ...rec([]), format: 'something' }],
    ['future version', { ...rec([]), version: 2 }],
    ['bad config', { ...rec([]), config: { angleMinDeg: 0 } }],
    ['bad line', { ...rec([]), lines: [[0, 5]] }],
    ['time going backwards', { ...rec([]), lines: [[100, 'a'], [50, 'b']] }],
  ])('rejects %s', (_, value) => {
    expect(() => parseRecording(value)).toThrow(RecordingError)
  })
})

/** A manual clock so replay timing can be tested without real waiting. */
function fakeClock() {
  let now = 0
  let pending: { at: number; fn: () => void } | null = null
  return {
    now: () => now,
    setTimer: (fn: () => void, ms: number) => {
      pending = { at: now + ms, fn }
      return pending
    },
    clearTimer: () => {
      pending = null
    },
    advance(ms: number) {
      const end = now + ms
      while (pending && pending.at <= end) {
        const p: { at: number; fn: () => void } = pending
        pending = null
        now = p.at
        p.fn()
      }
      now = end
    },
  }
}

describe('ReplaySource', () => {
  const lines: [number, string][] = [
    [0, '0,10'],
    [100, '5,20'],
    [300, 'garbage'],
    [400, '10,-1'],
  ]

  function run(opts: { speed?: number; loop?: boolean }) {
    const clock = fakeClock()
    const src = new ReplaySource(rec(lines), { ...opts, ...clock })
    const readings: Reading[] = []
    const raw: string[] = []
    const statuses: SourceStatus['kind'][] = []
    void src.start({
      onReading: (r) => readings.push(r),
      onLine: (l) => raw.push(l),
      onStatus: (s) => statuses.push(s.kind),
    })
    return { clock, src, readings, raw, statuses }
  }

  it('emits lines at their recorded times and ends idle', () => {
    const { clock, src, readings, raw, statuses } = run({})
    expect(raw).toEqual(['0,10'])
    clock.advance(99)
    expect(raw).toHaveLength(1)
    clock.advance(1)
    expect(raw).toEqual(['0,10', '5,20'])
    clock.advance(300)
    expect(raw).toHaveLength(4)
    expect(readings.map((r) => r.distanceCm)).toEqual([10, 20, null]) // garbage line skipped
    expect(statuses).toEqual(['running', 'idle'])
    expect(src.progress).toBe(1)
  })

  it('plays faster with speed', () => {
    const { clock, raw } = run({ speed: 4 })
    clock.advance(100) // 400 ms of recording
    expect(raw).toHaveLength(4)
  })

  it('starts over when looping', () => {
    const { clock, raw, statuses } = run({ loop: true })
    clock.advance(400)
    expect(raw).toHaveLength(5) // first line of the second pass
    expect(statuses).toEqual(['running'])
  })

  it('stops emitting after stop()', async () => {
    const { clock, src, raw } = run({})
    await src.stop()
    clock.advance(1000)
    expect(raw).toEqual(['0,10'])
  })
})
