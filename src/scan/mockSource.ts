import { parseLine } from './parser'
import type { ScanConfig, ScanSource, ScanSourceHandlers } from './types'

/**
 * A fake board: sweeps 0→180→0 like the firmware and "sees" a small room with
 * a wall, a box and an object that drifts around. Emits the same text lines the
 * Arduino would, including the occasional -1 and a 1207 cm glitch.
 */
export class MockSource implements ScanSource {
  readonly label = 'Simulation'
  private timer: ReturnType<typeof setInterval> | null = null
  private readonly config: ScanConfig
  private readonly stepMs: number

  constructor(config: ScanConfig, stepMs = 80) {
    this.config = config
    this.stepMs = stepMs
  }

  async start({ onReading, onStatus, onLine }: ScanSourceHandlers): Promise<void> {
    const { angleMinDeg, angleMaxDeg, angleStepDeg } = this.config
    let angle = angleMinDeg
    let dir = 1
    const t0 = performance.now()

    onStatus({ kind: 'running' })
    this.timer = setInterval(() => {
      const t = performance.now()
      const line = `${angle},${fakeDistance(angle, (t - t0) / 1000)}`
      onLine?.(line)
      const reading = parseLine(line, this.config, t)
      if (reading) onReading(reading)

      if (angle + dir * angleStepDeg > angleMaxDeg || angle + dir * angleStepDeg < angleMinDeg) dir = -dir
      angle += dir * angleStepDeg
    }, this.stepMs)
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }
}

function fakeDistance(angleDeg: number, seconds: number): string {
  const r = Math.random()
  if (r < 0.03) return '-1'
  if (r < 0.035) return '1207.87'

  // A wall 170 cm in front, seen at an angle: further away towards the sides.
  const a = (angleDeg * Math.PI) / 180
  let d = Math.min(380, 170 / Math.max(0.2, Math.sin(a)))

  // A fixed box on the right.
  if (angleDeg >= 30 && angleDeg <= 45) d = Math.min(d, 60)

  // Something drifting slowly across the room.
  const objAngle = 90 + 50 * Math.sin(seconds / 4)
  if (Math.abs(angleDeg - objAngle) < 8) d = Math.min(d, 100 + 20 * Math.cos(seconds / 3))

  const noise = (Math.random() - 0.5) * 2
  return (d + noise).toFixed(2)
}
