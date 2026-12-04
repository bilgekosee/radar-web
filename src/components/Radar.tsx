import { useEffect, useRef } from 'react'
import type { ScanBuffer } from '../scan/scanBuffer'

interface RadarProps {
  buffer: ScanBuffer
  /** Distance at the outer ring, in cm. */
  displayRangeCm: number
  /** How long a point stays visible after it was measured, in ms. */
  fadeMs: number
  /** Accessible name for the canvas. */
  label: string
}

const COLORS = {
  bg: '#04110a',
  grid: 'rgba(64, 255, 140, 0.18)',
  gridText: 'rgba(64, 255, 140, 0.55)',
  sweep: 'rgba(64, 255, 140, 0.9)',
  hit: [64, 255, 140] as const,
  far: [255, 80, 80] as const,
}

/**
 * Draws the sweep on a canvas every animation frame, reading straight from the
 * ScanBuffer. React only mounts it; new readings never cause a re-render.
 */
export function Radar({ buffer, displayRangeCm, fadeMs, label }: RadarProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const propsRef = useRef({ displayRangeCm, fadeMs })
  useEffect(() => {
    propsRef.current = { displayRangeCm, fadeMs }
  }, [displayRangeCm, fadeMs])

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    let raf = 0

    const resize = () => {
      const dpr = window.devicePixelRatio || 1
      const { width } = canvas.getBoundingClientRect()
      const height = width / 2 + 28
      canvas.style.height = `${height}px`
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    resize()

    const draw = () => {
      raf = requestAnimationFrame(draw)
      const { displayRangeCm, fadeMs } = propsRef.current
      const w = canvas.width / (window.devicePixelRatio || 1)
      const h = canvas.height / (window.devicePixelRatio || 1)
      const cx = w / 2
      const cy = h - 20
      const R = Math.min(cx - 8, cy - 8)
      const now = performance.now()

      ctx.fillStyle = COLORS.bg
      ctx.fillRect(0, 0, w, h)

      drawGrid(ctx, cx, cy, R, displayRangeCm)

      // Readings
      const toXY = (angleDeg: number, r: number) => {
        const a = (angleDeg * Math.PI) / 180
        return [cx + Math.cos(a) * r, cy - Math.sin(a) * r] as const
      }

      for (let i = 0; i < buffer.ranges.length; i++) {
        const d = buffer.ranges[i]
        const age = now - buffer.times[i]
        if (d === null || age > fadeMs) continue
        const alpha = 1 - age / fadeMs
        const angle = buffer.angleOf(i)
        const r = (Math.min(d, displayRangeCm) / displayRangeCm) * R
        const [x, y] = toXY(angle, r)
        const half = buffer.config.angleStepDeg / 2

        // Free space up to the hit, then "behind the object" in red, like a classic radar screen.
        ctx.fillStyle = rgba(COLORS.hit, 0.16 * alpha)
        sector(ctx, cx, cy, 0, r, angle - half, angle + half)
        if (d < displayRangeCm) {
          ctx.fillStyle = rgba(COLORS.far, 0.28 * alpha)
          sector(ctx, cx, cy, r, R, angle - half, angle + half)
          ctx.fillStyle = rgba(COLORS.hit, alpha)
          ctx.beginPath()
          ctx.arc(x, y, 3.5, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // Sweep line at the latest angle
      const latest = buffer.latest
      if (latest) {
        const [x, y] = toXY(latest.angleDeg, R)
        ctx.strokeStyle = COLORS.sweep
        ctx.lineWidth = 2
        ctx.shadowColor = COLORS.sweep
        ctx.shadowBlur = 12
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(x, y)
        ctx.stroke()
        ctx.shadowBlur = 0
      }
    }
    raf = requestAnimationFrame(draw)

    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
    }
  }, [buffer])

  return <canvas ref={canvasRef} className="radar-canvas" aria-label={label} role="img" />
}

function drawGrid(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, rangeCm: number) {
  ctx.strokeStyle = COLORS.grid
  ctx.fillStyle = COLORS.gridText
  ctx.lineWidth = 1
  ctx.font = '11px ui-monospace, SFMono-Regular, Menlo, monospace'

  const ringStep = niceStep(rangeCm / 4)
  ctx.textAlign = 'right'
  for (let d = ringStep; d <= rangeCm + 0.001; d += ringStep) {
    const r = (d / rangeCm) * R
    ctx.beginPath()
    ctx.arc(cx, cy, r, Math.PI, 2 * Math.PI)
    ctx.stroke()
    ctx.fillText(`${d} cm`, cx + r - 3, cy + 14)
  }

  ctx.textAlign = 'center'
  for (let a = 0; a <= 180; a += 30) {
    const rad = (a * Math.PI) / 180
    ctx.beginPath()
    ctx.moveTo(cx, cy)
    ctx.lineTo(cx + Math.cos(rad) * R, cy - Math.sin(rad) * R)
    ctx.stroke()
    if (a > 0 && a < 180) {
      ctx.fillText(`${a}°`, cx + Math.cos(rad) * (R - 14), cy - Math.sin(rad) * (R - 14))
    }
  }
}

/** Fill a ring segment between radii r0..r1 and angles a0..a1 (degrees, 0 = right, counter-clockwise). */
function sector(ctx: CanvasRenderingContext2D, cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) {
  const s = (-a1 * Math.PI) / 180
  const e = (-a0 * Math.PI) / 180
  ctx.beginPath()
  ctx.arc(cx, cy, r1, s, e)
  ctx.arc(cx, cy, r0, e, s, true)
  ctx.closePath()
  ctx.fill()
}

function niceStep(x: number) {
  const p = 10 ** Math.floor(Math.log10(x))
  const n = x / p
  return (n < 1.5 ? 1 : n < 3.5 ? 2.5 : n < 7.5 ? 5 : 10) * p
}

function rgba([r, g, b]: readonly [number, number, number], a: number) {
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(3)})`
}
