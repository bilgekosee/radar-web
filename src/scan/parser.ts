import type { Reading, ScanConfig } from './types'

/**
 * Parse one "angle,distance" line from the firmware.
 * Returns null for lines that are not readings at all (boot noise, half lines).
 * Returns a reading with distanceCm = null when the line is valid but the
 * distance should not be trusted (-1 timeout, or outside the sensor's range).
 */
export function parseLine(line: string, config: ScanConfig, t = 0): Reading | null {
  const parts = line.trim().split(',')
  if (parts.length !== 2 || parts[0] === '' || parts[1] === '') return null

  const angleDeg = Number(parts[0])
  const rawDistance = Number(parts[1])
  if (!Number.isFinite(angleDeg) || !Number.isFinite(rawDistance)) return null
  if (angleDeg < config.angleMinDeg || angleDeg > config.angleMaxDeg) return null

  const trusted = rawDistance >= config.rangeMinCm && rawDistance <= config.rangeMaxCm
  return { angleDeg, distanceCm: trusted ? rawDistance : null, t }
}

/**
 * Serial data arrives in arbitrary chunks ("10,48." then "12\r\n5,17").
 * This stream re-assembles them into whole lines.
 */
export class LineSplitter extends TransformStream<string, string> {
  constructor() {
    let buffer = ''
    super({
      transform(chunk, controller) {
        buffer += chunk
        const lines = buffer.split(/\r?\n/)
        buffer = lines.pop() ?? ''
        for (const line of lines) if (line.trim() !== '') controller.enqueue(line)
      },
      flush(controller) {
        if (buffer.trim() !== '') controller.enqueue(buffer)
      },
    })
  }
}
