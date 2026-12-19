'use client'
import { useRef, useState, type PointerEvent } from 'react'
import { ArrowRight, Check, Eye, Lock, RotateCcw, Undo2 } from 'lucide-react'
import { ink, type Album, type Drawing } from '@/lib/collection'
import { nameOf, roles, slots, type View } from '@/lib/game'
import { send, message } from '@/lib/client'
import type { Props } from './RoomClient'

function coordinates(stroke: string) {
  const points = []
  for (let i = 1; i < stroke.length; i += 4) {
    points.push(parseInt(stroke.slice(i, i + 2), 16) + ',' + parseInt(stroke.slice(i + 2, i + 4), 16))
  }
  return points.length === 1 ? points[0] + ' ' + points[0] : points.join(' ')
}
function Strokes({ drawing }: { drawing: Drawing }) {
  return (
    <g fill="none" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
      {drawing.map((stroke, i) => (
        <polyline key={i} stroke={ink[Number(stroke[0])]} points={coordinates(stroke)} />
      ))}
    </g>
  )
}
function Picture({ drawing }: { drawing: Drawing }) {
  return (
    <svg className="sketch" viewBox="0 0 255 170" role="img" aria-label="Player drawing">
      <Strokes drawing={drawing} />
    </svg>
  )
}
function point(e: PointerEvent<SVGSVGElement>) {
  const rect = e.currentTarget.getBoundingClientRect()
  const encode = (n: number, max: number) =>
    Math.max(0, Math.min(max, Math.round(n)))
      .toString(16)
      .padStart(2, '0')
  return (
    encode(((e.clientX - rect.left) * 255) / rect.width, 255) +
    encode(((e.clientY - rect.top) * 170) / rect.height, 170)
  )
}
function Pad({ drawing, set }: { drawing: Drawing; set: (value: Drawing) => void }) {
  const [pen, select] = useState(0)
  const pointer = useRef<number | null>(null)
  const strokes = useRef<Drawing>([])
  const maxed = drawing.length >= 80 || drawing.join('').length > 5995
  function draw(e: PointerEvent<SVGSVGElement>, first: boolean) {
    if (first) {
      if (pointer.current !== null || maxed || e.button !== 0) return
      e.currentTarget.setPointerCapture(e.pointerId)
      pointer.current = e.pointerId
      strokes.current = [...drawing, String(pen) + point(e)]
    } else {
      if (pointer.current !== e.pointerId || strokes.current.join('').length > 5996) return
      const pos = point(e)
      const stroke = strokes.current.at(-1)!
      if (stroke.endsWith(pos)) return
      strokes.current = [...strokes.current.slice(0, -1), stroke + pos]
    }
    set(strokes.current)
  }
  return (
    <div className="stack pad">
      <svg
        className="sketch"
        viewBox="0 0 255 170"
        aria-label="Drawing pad"
        onPointerDown={(e) => draw(e, true)}
        onPointerMove={(e) => draw(e, false)}
        onLostPointerCapture={(e) => {
          if (e.pointerId === pointer.current) pointer.current = null
        }}
      >
        <Strokes drawing={drawing} />
      </svg>
      <div className="row">
        <div className="pens">
          {ink.map((color, i) => (
            <button
              key={color}
              aria-pressed={pen === i}
              aria-label={['Green pen', 'Orange pen', 'Blue pen', 'Purple pen'][i]}
              onClick={() => select(i)}
            >
              <i style={{ background: color }}>{pen === i && <Check />}</i>
            </button>
          ))}
        </div>
        <button
          className="icon"
          disabled={!drawing.length}
          aria-label="Undo stroke"
          onClick={() => set(drawing.slice(0, -1))}
        >
          <Undo2 />
        </button>
        <button
          className="icon"
          disabled={!drawing.length}
          aria-label="Clear drawing"
          onClick={() => {
            if (confirm('Erase your drawing?')) set([])
          }}
        >
          <RotateCcw />
        </button>
      </div>
      {maxed && <small>Pad full. Undo a stroke or pass your drawing.</small>}
    </div>
  )
}
export function Pass({ v, open, busy }: { v: View; open: () => void; busy?: boolean }) {
  return (
    <div className="paper stack text-center">
      <Lock className="mx-auto" size={30} />
      <h2>
        {v.mode === 2 ? 'Pass to ' : 'Your turn, '}
        {nameOf(v, v.nextPicker!)}
      </h2>
      <p>Private · Everyone else look away.</p>
      <button className="primary" disabled={busy} onClick={open}>
        <Eye />
        {busy ? 'Opening…' : v.game === 9 ? 'Open my turn' : 'Show menu'}
      </button>
    </div>
  )
}
export function Relay({ v, act }: Props) {
  const [input, show] = useState<string | Drawing>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [drawing, set] = useState<Drawing>([])
  const [caption, write] = useState('')
  const slot = v.nextPicker
  const sketch = v.turn % 2 === 0
  async function open() {
    wait(true)
    fail('')
    try {
      const data = await send('peek', v.code, { epoch: v.epoch })
      if ('guest' in data || data.nextPicker !== slot || !data.extra?.input)
        throw new Error('This turn has changed. Refresh the room.')
      show(data.extra.input)
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <div className="row">
        <b>
          Step {v.turn + 1} of 4 · {sketch ? 'Draw' : 'Guess'}
        </b>
        <small>{v.lockedCount} / 4 sent</small>
      </div>
      {error && <p role="alert">{error}</p>}
      {!slot ? (
        <p className="notice">Sent! Keep it a secret while the others finish.</p>
      ) : input === undefined ? (
        <Pass v={v} open={open} busy={busy} />
      ) : (
        <>
          <div className="row">
            <span className="eyebrow">Private · {nameOf(v, slot)}</span>
            <button className="text-button" onClick={() => show(undefined)}>
              Hide
            </button>
          </div>
          {typeof input === 'string' ? (
            <>
              <h2>Draw “{input}”</h2>
              <small>No words or numbers. Stick figures welcome.</small>
              <Pad drawing={drawing} set={set} />
            </>
          ) : (
            <>
              <Picture drawing={input} />
              <label>
                What do you see?
                <input
                  maxLength={60}
                  autoComplete="off"
                  value={caption}
                  onChange={(e) => write(e.target.value)}
                  placeholder="A short, funny guess"
                />
              </label>
            </>
          )}
          <button
            className="primary"
            disabled={sketch ? !drawing.length : !caption.trim()}
            onClick={() => act('passSketch', { slot, value: sketch ? drawing : caption })}
          >
            {sketch ? 'Pass drawing' : 'Pass guess'} <ArrowRight />
          </button>
        </>
      )}
    </>
  )
}
export function Gallery({ v, album }: { v: View; album: Album }) {
  const [index, flip] = useState(0)
  const origin = roles(index).actor
  const { steps, seed } = album[origin]
  return (
    <section className="paper stack">
      <span className="eyebrow">Picture stories · {index + 1} of 4</span>
      <div className="story-tabs">
        {slots.map((_, i) => (
          <button
            key={i}
            aria-label={'Story ' + (i + 1)}
            aria-pressed={index === i}
            onClick={() => flip(i)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <h2>{seed}</h2>
      {steps.map((step, i) => (
        <div key={i} className="story-step">
          <small>
            {nameOf(v, roles(index + i).actor)}{' '}
            {i % 2 === 0 ? 'drew' : i === 3 ? 'ended with' : 'guessed'}
          </small>
          {typeof step === 'string' ? <h3>“{step}”</h3> : <Picture drawing={step} />}
        </div>
      ))}
      <button
        className="secondary"
        onClick={() => {
          flip((index + 1) % 4)
          window.scrollTo(0, 0)
        }}
      >
        Next story <ArrowRight />
      </button>
    </section>
  )
}
