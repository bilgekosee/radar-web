import type { Reading, ScanConfig } from './types'

/** The shape of sensor_msgs/LaserScan, in metres and radians, for the ROS 2 part later. */
export interface LaserScanLike {
  angle_min: number
  angle_max: number
  angle_increment: number
  range_min: number
  range_max: number
  ranges: number[]
}

/**
 * Holds the latest reading for every angle bin of the sweep.
 * Lives outside React state so the canvas can read it every frame without re-rendering.
 */
export class ScanBuffer {
  readonly config: ScanConfig
  readonly ranges: (number | null)[]
  readonly times: number[]
  latest: Reading | null = null
  count = 0

  constructor(config: ScanConfig) {
    this.config = config
    const bins = Math.floor((config.angleMaxDeg - config.angleMinDeg) / config.angleStepDeg) + 1
    this.ranges = new Array(bins).fill(null)
    this.times = new Array(bins).fill(-Infinity)
  }

  binOf(angleDeg: number): number {
    const i = Math.round((angleDeg - this.config.angleMinDeg) / this.config.angleStepDeg)
    return Math.min(this.ranges.length - 1, Math.max(0, i))
  }

  angleOf(bin: number): number {
    return this.config.angleMinDeg + bin * this.config.angleStepDeg
  }

  push(reading: Reading): void {
    const bin = this.binOf(reading.angleDeg)
    this.ranges[bin] = reading.distanceCm
    this.times[bin] = reading.t
    this.latest = reading
    this.count++
  }

  clear(): void {
    this.ranges.fill(null)
    this.times.fill(-Infinity)
    this.latest = null
    this.count = 0
  }

  toLaserScan(): LaserScanLike {
    const rad = Math.PI / 180
    const { angleMinDeg, angleMaxDeg, angleStepDeg, rangeMinCm, rangeMaxCm } = this.config
    return {
      angle_min: angleMinDeg * rad,
      angle_max: angleMaxDeg * rad,
      angle_increment: angleStepDeg * rad,
      range_min: rangeMinCm / 100,
      range_max: rangeMaxCm / 100,
      ranges: this.ranges.map((r) => (r === null ? Infinity : r / 100)),
    }
  }
}
