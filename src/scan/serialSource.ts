import { LineSplitter, parseLine } from './parser'
import type { ScanConfig, ScanSource, ScanSourceHandlers } from './types'

export const isWebSerialSupported = () => typeof navigator !== 'undefined' && 'serial' in navigator

/**
 * Reads "angle,distance" lines from the Arduino over USB with the Web Serial API.
 * start() must be called from a user gesture (a click), because it opens the port picker.
 */
export class SerialSource implements ScanSource {
  readonly label = 'USB Serial'
  private port: SerialPort | null = null
  private reader: ReadableStreamDefaultReader<string> | null = null
  private pipeDone: Promise<void> | null = null
  private stopping = false
  private readonly baudRate: number
  private readonly config: ScanConfig

  constructor(baudRate: number, config: ScanConfig) {
    this.baudRate = baudRate
    this.config = config
  }

  async start({ onReading, onStatus, onLine }: ScanSourceHandlers): Promise<void> {
    if (!isWebSerialSupported()) {
      onStatus({ kind: 'error', message: 'Bu tarayıcı Web Serial desteklemiyor. Chrome veya Edge kullan.' })
      return
    }

    onStatus({ kind: 'connecting' })
    try {
      this.port = await navigator.serial.requestPort()
      await this.port.open({ baudRate: this.baudRate })
    } catch (err) {
      this.port = null
      onStatus(errorStatus(err))
      return
    }

    this.stopping = false
    const port = this.port
    navigator.serial.addEventListener('disconnect', this.onDisconnect)
    this.disconnectHandler = () => onStatus({ kind: 'error', message: 'Kart çıkarıldı.' })

    const decoder = new TextDecoderStream()
    this.pipeDone = port.readable!.pipeTo(decoder.writable as WritableStream<Uint8Array>).catch(() => {})
    this.reader = decoder.readable.pipeThrough(new LineSplitter()).getReader()
    onStatus({ kind: 'running' })

    try {
      for (;;) {
        const { value, done } = await this.reader.read()
        if (done) break
        onLine?.(value)
        const reading = parseLine(value, this.config, performance.now())
        if (reading) onReading(reading)
      }
    } catch (err) {
      if (!this.stopping) onStatus(errorStatus(err))
    }
  }

  async stop(): Promise<void> {
    this.stopping = true
    navigator.serial?.removeEventListener('disconnect', this.onDisconnect)
    try {
      await this.reader?.cancel()
    } catch {
      /* already closed */
    }
    await this.pipeDone
    try {
      await this.port?.close()
    } catch {
      /* port already gone */
    }
    this.reader = null
    this.pipeDone = null
    this.port = null
  }

  private disconnectHandler: (() => void) | null = null
  private onDisconnect = (event: Event) => {
    if (event.target === this.port) {
      this.disconnectHandler?.()
      void this.stop()
    }
  }
}

function errorStatus(err: unknown) {
  if (err instanceof DOMException && err.name === 'NotFoundError') {
    return { kind: 'idle' } as const // user closed the picker
  }
  if (err instanceof DOMException && err.name === 'InvalidStateError') {
    return { kind: 'error', message: 'Port zaten açık. Arduino IDE Serial Monitor açıksa kapat.' } as const
  }
  const message = err instanceof Error ? err.message : String(err)
  return { kind: 'error', message } as const
}
