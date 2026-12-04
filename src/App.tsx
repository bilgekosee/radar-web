import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Radar } from './components/Radar'
import { LANGS, useLang, type MessageKey } from './i18n'
import { MockSource } from './scan/mockSource'
import { durationMs, parseRecording, Recorder, recordingFileName, type Recording } from './scan/recording'
import { ReplaySource } from './scan/replaySource'
import { ScanBuffer } from './scan/scanBuffer'
import { isWebSerialSupported, SerialSource } from './scan/serialSource'
import { DEFAULT_SCAN_CONFIG, type ScanSource, type SourceErrorCode, type SourceStatus } from './scan/types'

type SourceKind = 'serial' | 'mock' | 'replay'
type T = (key: MessageKey) => string
const BAUD_RATES = [9600, 19200, 57600, 115200]
const SPEEDS = [0.5, 1, 2, 4]
const LOG_LINES = 40

interface Stats {
  angle: number | null
  distance: number | null
  rate: number
  invalid: number
  total: number
  recorded: number
  progress: number
}

export default function App() {
  const { lang, setLang, t } = useLang()
  const serialSupported = isWebSerialSupported()
  const buffer = useMemo(() => new ScanBuffer(DEFAULT_SCAN_CONFIG), [])
  const recorder = useMemo(() => new Recorder(), [])
  const sourceRef = useRef<ScanSource | null>(null)
  const logRef = useRef<string[]>([])
  const invalidRef = useRef(0)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [kind, setKind] = useState<SourceKind>(serialSupported ? 'serial' : 'mock')
  const [baud, setBaud] = useState(9600)
  const [status, setStatus] = useState<SourceStatus>({ kind: 'idle' })
  const [rangeCm, setRangeCm] = useState(200)
  const [fadeMs, setFadeMs] = useState(4000)
  const [stats, setStats] = useState<Stats>({
    angle: null,
    distance: null,
    rate: 0,
    invalid: 0,
    total: 0,
    recorded: 0,
    progress: 0,
  })
  const [log, setLog] = useState<string[]>([])
  const [copied, setCopied] = useState(false)

  const [recording, setRecording] = useState(false)
  const [loaded, setLoaded] = useState<{ rec: Recording; name: string } | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [speed, setSpeed] = useState(1)
  const [loop, setLoop] = useState(true)

  const active = status.kind === 'running' || status.kind === 'connecting'

  // Readings land in refs; the UI samples them a few times a second instead of re-rendering per line.
  useEffect(() => {
    let lastCount = buffer.count
    let lastT = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      const rate = ((buffer.count - lastCount) * 1000) / (now - lastT)
      lastCount = buffer.count
      lastT = now
      const src = sourceRef.current
      setStats({
        angle: buffer.latest?.angleDeg ?? null,
        distance: buffer.latest?.distanceCm ?? null,
        rate,
        invalid: invalidRef.current,
        total: buffer.count,
        recorded: recorder.count,
        progress: src instanceof ReplaySource ? src.progress : 0,
      })
      setLog([...logRef.current])
    }, 250)
    return () => clearInterval(id)
  }, [buffer, recorder])

  useEffect(() => () => void sourceRef.current?.stop(), [])

  function makeSource(): ScanSource | null {
    if (kind === 'serial') return new SerialSource(baud, DEFAULT_SCAN_CONFIG)
    if (kind === 'mock') return new MockSource(DEFAULT_SCAN_CONFIG)
    return loaded ? new ReplaySource(loaded.rec, { speed, loop }) : null
  }

  async function connect() {
    const source = makeSource()
    if (!source) return
    if (kind === 'replay') {
      clear()
      setLoadError(null)
    }
    sourceRef.current = source
    await source.start({
      onStatus: setStatus,
      onReading: (r) => {
        if (r.distanceCm === null) invalidRef.current++
        buffer.push(r)
      },
      onLine: (line) => {
        recorder.add(line)
        const l = logRef.current
        l.push(line)
        if (l.length > LOG_LINES) l.splice(0, l.length - LOG_LINES)
      },
    })
  }

  async function disconnect() {
    if (recorder.active) finishRecording()
    await sourceRef.current?.stop()
    sourceRef.current = null
    setStatus({ kind: 'idle' })
  }

  function clear() {
    buffer.clear()
    invalidRef.current = 0
    logRef.current = []
  }

  function startRecording() {
    recorder.start()
    setRecording(true)
  }

  function finishRecording() {
    const rec = recorder.stop(kind, DEFAULT_SCAN_CONFIG)
    setRecording(false)
    if (rec.lines.length === 0) return
    const name = recordingFileName(rec)
    download(name, JSON.stringify(rec))
    setLoaded({ rec, name })
    setLoadError(null)
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const rec = parseRecording(JSON.parse(await file.text()))
      setLoaded({ rec, name: file.name })
      setLoadError(null)
    } catch {
      setLoadError(t('loadError'))
    }
  }

  async function exportScan() {
    const json = JSON.stringify(buffer.toLaserScan(), (_, v) => (v === Infinity ? null : v), 2)
    try {
      await navigator.clipboard.writeText(json)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch {
      /* clipboard blocked */
    }
  }

  const startLabel = kind === 'serial' ? t('connect') : kind === 'mock' ? t('startSim') : t('play')

  return (
    <main className="app">
      <header className="app-header">
        <div>
          <h1>Radar</h1>
          <p className="subtitle">{t('subtitle')}</p>
        </div>
        <div className="header-side">
          <div className="lang-switch" role="group" aria-label={t('language')}>
            {LANGS.map((l) => (
              <button key={l} aria-pressed={lang === l} onClick={() => setLang(l)}>
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <StatusPill status={status} t={t} />
        </div>
      </header>

      <section className="panel controls" aria-label={t('connection')}>
        <label>
          {t('source')}
          <select value={kind} disabled={active} onChange={(e) => setKind(e.target.value as SourceKind)}>
            <option value="serial" disabled={!serialSupported}>
              {serialSupported ? t('sourceSerial') : t('sourceSerialUnsupported')}
            </option>
            <option value="mock">{t('sourceMock')}</option>
            <option value="replay">{t('sourceReplay')}</option>
          </select>
        </label>

        {kind === 'serial' && (
          <label>
            {t('baud')}
            <select value={baud} disabled={active} onChange={(e) => setBaud(Number(e.target.value))}>
              {BAUD_RATES.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </label>
        )}

        {kind === 'replay' && (
          <>
            <label>
              {t('speed')}
              <select value={speed} disabled={active} onChange={(e) => setSpeed(Number(e.target.value))}>
                {SPEEDS.map((s) => (
                  <option key={s} value={s}>
                    {s}×
                  </option>
                ))}
              </select>
            </label>
            <label className="check">
              <input type="checkbox" checked={loop} disabled={active} onChange={(e) => setLoop(e.target.checked)} />
              {t('loop')}
            </label>
          </>
        )}

        {active ? (
          <button className="btn danger" onClick={disconnect}>
            {t('stop')}
          </button>
        ) : (
          <button className="btn primary" onClick={connect} disabled={kind === 'replay' && !loaded}>
            {startLabel}
          </button>
        )}

        {kind !== 'replay' &&
          (recording ? (
            <button className="btn rec on" onClick={finishRecording}>
              <span className="rec-dot" aria-hidden /> {t('stopRecording')} · {stats.recorded}
            </button>
          ) : (
            <button className="btn rec" onClick={startRecording} disabled={!active}>
              <span className="rec-dot" aria-hidden /> {t('record')}
            </button>
          ))}

        <button className="btn" onClick={clear}>
          {t('clear')}
        </button>
      </section>

      {kind === 'replay' && (
        <section className="panel replay-info">
          <button className="btn small" onClick={() => fileInputRef.current?.click()} disabled={active}>
            {t('loadRecording')}
          </button>
          <input ref={fileInputRef} type="file" accept=".json,application/json" hidden onChange={onFile} />
          {loaded ? (
            <span className="file-meta">
              <strong>{loaded.name}</strong> · {loaded.rec.lines.length} {t('lines')} ·{' '}
              {(durationMs(loaded.rec) / 1000).toFixed(1)} {t('seconds')}
            </span>
          ) : (
            <span className="file-meta">{t('noRecording')}</span>
          )}
          {loadError && <span className="file-error">{loadError}</span>}
          {active && (
            <progress className="replay-progress" value={stats.progress} max={1} aria-label={t('progress')} />
          )}
        </section>
      )}

      {!serialSupported && <p className="notice">{t('noSerial')}</p>}

      <section className="radar-wrap">
        <Radar buffer={buffer} displayRangeCm={rangeCm} fadeMs={fadeMs} label={t('radarLabel')} />
      </section>

      <section className="grid">
        <div className="panel">
          <h2>{t('reading')}</h2>
          <dl className="stats">
            <Stat label={t('angle')} value={stats.angle === null ? '—' : `${stats.angle}°`} />
            <Stat label={t('distance')} value={stats.distance === null ? '—' : `${stats.distance.toFixed(1)} cm`} />
            <Stat label={t('rate')} value={`${stats.rate.toFixed(1)} ${t('perSecond')}`} />
            <Stat label={t('invalid')} value={`${stats.invalid} / ${stats.total}`} />
          </dl>
        </div>

        <div className="panel">
          <h2>{t('view')}</h2>
          <label className="slider">
            <span>
              {t('range')} <output>{rangeCm} cm</output>
            </span>
            <input type="range" min={25} max={400} step={25} value={rangeCm} onChange={(e) => setRangeCm(+e.target.value)} />
          </label>
          <label className="slider">
            <span>
              {t('trail')}{' '}
              <output>
                {(fadeMs / 1000).toFixed(1)} {t('seconds')}
              </output>
            </span>
            <input type="range" min={500} max={10000} step={500} value={fadeMs} onChange={(e) => setFadeMs(+e.target.value)} />
          </label>
          <button className="btn small" onClick={exportScan}>
            {copied ? t('copied') : t('copyScan')}
          </button>
        </div>

        <div className="panel log-panel">
          <h2>{t('serialOutput')}</h2>
          <pre className="log" aria-live="off">
            {log.length ? log.join('\n') : t('noData')}
          </pre>
        </div>
      </section>
    </main>
  )
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

const ERROR_KEYS: Record<SourceErrorCode, MessageKey> = {
  unsupported: 'errUnsupported',
  portBusy: 'errPortBusy',
  unplugged: 'errUnplugged',
  unknown: 'errUnknown',
}

function StatusPill({ status, t }: { status: SourceStatus; t: T }) {
  let text: string
  switch (status.kind) {
    case 'idle':
      text = t('statusIdle')
      break
    case 'connecting':
      text = t('statusConnecting')
      break
    case 'running':
      text = t('statusRunning')
      break
    case 'error':
      text = t(ERROR_KEYS[status.code]) + (status.detail ? `: ${status.detail}` : '')
  }
  return (
    <span className={`pill pill-${status.kind}`} role="status">
      {text}
    </span>
  )
}
