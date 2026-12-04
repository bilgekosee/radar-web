import { describe, expect, it } from 'vitest'
import { LineSplitter, parseLine } from './parser'
import { ScanBuffer } from './scanBuffer'
import { DEFAULT_SCAN_CONFIG as cfg } from './types'

describe('parseLine', () => {
  it('reads a normal line', () => {
    expect(parseLine('10,48.12', cfg)).toEqual({ angleDeg: 10, distanceCm: 48.12, t: 0 })
  })

  it('tolerates CR and spaces', () => {
    expect(parseLine(' 5,171.90\r', cfg)?.distanceCm).toBe(171.9)
  })

  it('marks -1 (no echo) as untrusted but keeps the angle', () => {
    expect(parseLine('90,-1', cfg)).toEqual({ angleDeg: 90, distanceCm: null, t: 0 })
  })

  it('marks out-of-range distances like 1207.87 as untrusted', () => {
    expect(parseLine('45,1207.87', cfg)?.distanceCm).toBeNull()
  })

  it.each(['', 'hello', '10', '10,', ',5', '10,abc', '1,2,3', '200,50', '-5,50'])(
    'rejects %j',
    (line) => {
      expect(parseLine(line, cfg)).toBeNull()
    },
  )
})

describe('LineSplitter', () => {
  it('re-assembles lines split across chunks', async () => {
    const chunks = ['0,17', '2.35\r\n5,171', '.90\n10,48.12']
    const stream = new ReadableStream<string>({
      start(c) {
        chunks.forEach((x) => c.enqueue(x))
        c.close()
      },
    }).pipeThrough(new LineSplitter())

    const out: string[] = []
    for await (const line of stream) out.push(line)
    expect(out).toEqual(['0,172.35', '5,171.90', '10,48.12'])
  })
})

describe('ScanBuffer', () => {
  it('bins angles and exports a LaserScan in metres', () => {
    const buf = new ScanBuffer(cfg)
    expect(buf.ranges).toHaveLength(37)
    buf.push({ angleDeg: 10, distanceCm: 50, t: 1 })
    buf.push({ angleDeg: 90, distanceCm: null, t: 2 })
    const scan = buf.toLaserScan()
    expect(scan.ranges[2]).toBeCloseTo(0.5)
    expect(scan.ranges[18]).toBe(Infinity)
    expect(scan.angle_max).toBeCloseTo(Math.PI)
  })
})
