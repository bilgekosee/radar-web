/** One measurement from the board: the angle the motor was at, and what the sensor saw. */
export interface Reading {
  angleDeg: number
  /** null when the sensor returned no trustworthy echo (the firmware sends -1). */
  distanceCm: number | null
  /** performance.now() timestamp when the reading arrived. */
  t: number
}

/** Geometry of a sweep. Mirrors the fields of a ROS 2 sensor_msgs/LaserScan. */
export interface ScanConfig {
  angleMinDeg: number
  angleMaxDeg: number
  angleStepDeg: number
  rangeMinCm: number
  rangeMaxCm: number
}

export const DEFAULT_SCAN_CONFIG: ScanConfig = {
  angleMinDeg: 0,
  angleMaxDeg: 180,
  angleStepDeg: 5,
  rangeMinCm: 2,
  rangeMaxCm: 400,
}

/** Language-independent error codes; the UI turns them into text. */
export type SourceErrorCode = 'unsupported' | 'portBusy' | 'unplugged' | 'unknown'

export type SourceStatus =
  | { kind: 'idle' }
  | { kind: 'connecting' }
  | { kind: 'running' }
  | { kind: 'error'; code: SourceErrorCode; detail?: string }

export interface ScanSourceHandlers {
  onReading: (reading: Reading) => void
  onStatus: (status: SourceStatus) => void
  /** Raw text lines, for the log panel. */
  onLine?: (line: string) => void
}

/** Anything that can produce readings: the USB serial port, a simulator, later rosbridge. */
export interface ScanSource {
  readonly label: string
  start(handlers: ScanSourceHandlers): Promise<void>
  stop(): Promise<void>
}
