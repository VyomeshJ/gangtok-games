'use client'
import { useState, useEffect } from 'react'
import { Check, Eye, EyeOff, KeyRound, Leaf, Lock, Star, Timer } from 'lucide-react'
import {
  deviceName,
  devices,
  nameOf,
  roles,
  slots,
  team,
  teams,
  themes,
  type Slot,
  type View,
} from '@/lib/game'
import { message, send } from '@/lib/client'
import type { Props } from './RoomClient'
import { TeamName } from './Shared'

function Next({ v, act, label, disabled }: { label: string; disabled?: boolean } & Props) {
  return v.me === v.host ? (
    <button className="primary" disabled={disabled} onClick={() => act('next')}>
      {label}
    </button>
  ) : (
    <p className="notice">{deviceName(v, v.host)} will continue.</p>
  )
}
function Prompt({ v, act }: Props) {
  const [card, set] = useState(''),
    [error, fail] = useState(''),
    [loading, wait] = useState(false)
  const actor = nameOf(v, roles(v.turn).actor)
  useEffect(() => {
    const hide = () => set('')
    window.addEventListener('blur', hide)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.removeEventListener('blur', hide)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [])
  async function reveal() {
    if (loading) return
    fail('')
    wait(true)
    try {
      const fresh = await send('peek', v.code, { epoch: v.epoch })
      if (!('guest' in fresh) && fresh.prompt && !document.hidden) set(fresh.prompt)
      else fail('That card is no longer available.')
    } catch (e) {
      fail(message(e))
    } finally {
      wait(false)
    }
  }
  return (
    <section className="paper stack">
      <span className="eyebrow">Private · {actor} only</span>
      {!card ? (
        <>
          <h3>
            {v.mode === 2 ? 'Pass to ' + actor + ' — teammate look away' : 'Keep your screen hidden'}
          </h3>
          <button className="secondary" disabled={loading} onClick={reveal}>
            <Eye /> {loading ? 'Opening…' : 'Reveal prompt'}
          </button>
        </>
      ) : (
        <>
          <h2>{card}</h2>
          <details>
            <summary>Acting tip</summary>
            <p>
              {v.category === 'Everyday'
                ? 'Try one slow gesture and a big facial expression.'
                : 'Show the word count on your fingers. Act one word at a time.'}
            </p>
          </details>
          {!v.skipped && (
            <button
              className="secondary"
              onClick={async () => {
                if (await act('skipPrompt')) set('')
              }}
            >
              Skip once · Keep clock
            </button>
          )}
          <button
            className="primary"
            onClick={async () => {
              set('')
              if (v.phase === 'prepare' && !v.actorReady) await act('actorReady')
            }}
          >
            <EyeOff /> {v.phase === 'prepare' && !v.actorReady ? 'Hide & signal ready' : 'Hide prompt'}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {v.mode === 2 && !card && v.actorReady && <p>Prompt hidden. You can pass the phone back.</p>}
    </section>
  )
}
export function Performance({ v, act }: Props) {
  const [correcting, change] = useState(false)
  const { actor, guesser, ref } = roles(v.turn),
    cinema = v.game === 4
  const acting = v.mine.includes(actor),
    referee = v.mine.includes(ref)
  const row = (cinema ? v.cinema : v.zoom)[v.turn]
  const scores = cinema
    ? ([
        [2, 'Guessed'],
        [0, 'Missed'],
      ] as const)
    : ([
        [3, 'First guess'],
        [1, 'Second guess'],
        [0, 'Missed'],
      ] as const)
  const who = (k: Slot) => nameOf(v, k) + (v.mine.includes(k) ? ' · You' : '')
  return (
    <>
      <section className="paper stack">
        <span className="eyebrow">
          Turn {v.turn + 1} / 8 · {team(actor)}
        </span>
        <h2>{cinema ? v.category : themes[Math.floor(v.turn / 2)]}</h2>
        <dl>
          {[
            [cinema ? 'Acts' : 'Shows', actor],
            ['Guesses', guesser],
            ['Referees', ref],
          ].map(([task, slot]) => (
            <div className="row" key={task}>
              <dt>{task}</dt>
              <dd>{who(slot as Slot)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {v.phase === 'turnResult' ? (
        <section className="paper stack">
          <h2>
            {team(actor)} +{row.points}
          </h2>
          {row.prompt ? (
            <p>
              The final prompt was <b>{row.prompt}</b>.
            </p>
          ) : (
            <p>Show the original picture in person.</p>
          )}
          {row.log.map((line, i) => (
            <p className="notice" key={i}>
              {line}
            </p>
          ))}
          {referee && (
            <button className="text-button" onClick={() => change(!correcting)}>
              {correcting ? 'Cancel correction' : 'Undo / correct score'}
            </button>
          )}
          {!correcting && <Next v={v} act={act} label={v.turn === 7 ? 'See results' : 'Next turn'} />}
        </section>
      ) : (
        <>
          {cinema && acting && <Prompt key={v.epoch + String(v.skipped)} v={v} act={act} />}
          {v.phase === 'prepare' ? (
            <>
              {acting && !cinema && (
                <div className="paper stack">
                  <h3>{nameOf(v, actor)}, prepare your photo</h3>
                  <p>
                    Open your gallery and zoom in. No repeat subjects. Say “ready” aloud when set. You
                    can stay in the gallery while {nameOf(v, ref)} starts.
                  </p>
                  {!v.actorReady && (
                    <button className="secondary" onClick={() => act('actorReady')}>
                      Photo ready
                    </button>
                  )}
                </div>
              )}
              <p className="notice">
                {v.actorReady
                  ? `${nameOf(v, actor)} is ready. ${nameOf(v, ref)} starts the clock.`
                  : cinema
                    ? 'Wait for ' + nameOf(v, actor) + ' to hide the prompt.'
                    : 'Wait for ' + nameOf(v, actor) + ' to say “ready”.'}{' '}
                {v.mine.includes(guesser) ? 'You guess aloud.' : ''}
              </p>
              {referee && (
                <button
                  className="primary"
                  disabled={cinema && !v.actorReady}
                  onClick={() => act('clock', { spoken: !cinema })}
                >
                  <Timer />
                  {!cinema && !v.actorReady ? 'Heard “ready” · ' : ''}Start {cinema ? 45 : 20} seconds
                </button>
              )}
            </>
          ) : (
            <>
              <p className="notice">
                {cinema
                  ? `${nameOf(v, actor)} acts silently. ${nameOf(v, guesser)} can guess more than once.`
                  : v.second
                    ? `Zoom out now! ${nameOf(v, ref)}, say it aloud. One last guess.`
                    : `${nameOf(v, actor)}, show one detail. ${nameOf(v, guesser)}, make one guess.`}
              </p>
              {!cinema && !v.second && referee && (
                <button className="primary" onClick={() => act('zoomOut')}>
                  First miss · Zoom out now
                </button>
              )}
              {!referee && <p>{nameOf(v, ref)} will record the result.</p>}
            </>
          )}
        </>
      )}
      {referee && (v.phase === 'clock' || correcting) && (
        <section className="paper stack">
          <h3>Record the result</h3>
          <p>Count only answers spoken in time. You can record them after the clock ends.</p>
          {scores.map(([points, label]) => (
            <button
              className="secondary"
              key={points}
              disabled={correcting ? points === row.points : points === 1 && !v.second}
              onClick={async () => {
                if (
                  confirm(`${label} · Save ${points} points for ${team(actor)}?`) &&
                  (await act(correcting ? 'correct' : 'score', { points, confirm: true }))
                )
                  change(false)
              }}
            >
              {label} · +{points}
            </button>
          ))}
        </section>
      )}
    </>
  )
}
function Tin({ text }: { text: string }) {
  return (
    <span
      className={
        'tin ' + (text.includes('Round') ? 'round ' : '') + (text.includes('blue') ? 'blue' : '')
      }
    >
      {text.includes('star') ? <Star /> : <Leaf />}
    </span>
  )
}
function Cards({ v, only }: { v: View; only?: Slot }) {
  return (
    <>
      {v.cards
        ?.filter((c) => !only || only === c.slot)
        .map((c) => (
          <div className="note-card" key={c.slot}>
            {v.lock === 2 && <Tin text={c.text} />}
            <div>
              <b>{nameOf(v, c.slot)}</b>
              <p>{c.text}</p>
            </div>
          </div>
        ))}
    </>
  )
}
function Editor({ v, act }: Props) {
  const editor = slots[v.lock],
    mine = v.mine.includes(editor)
  const [at, select] = useState(0)
  const change = (draft: string[]) => act('draft', { draft })
  const clear = () => {
    select(0)
    void change(v.lock === 1 ? ['', '', '', ''] : [])
  }
  return (
    <section className="paper stack">
      <h3>{mine ? 'Your turn to edit' : 'Help ' + nameOf(v, editor) + ' decide'}</h3>
      <p>{nameOf(v, editor)} enters the answer. Everyone sees each change.</p>
      {v.lock === 0 && (
        <div className="notice">
          {v.draft.join(' → ') || 'Tap the stamps in order. Tap again to remove.'}
        </div>
      )}
      {v.lock === 1 ? (
        <>
          <div className="digits">
            {v.order?.map((place, i) => (
              <button
                aria-label={place + ' digit ' + (v.draft[i] || 'empty')}
                className={at === i && mine ? 'selected' : ''}
                key={place}
                disabled={!mine}
                onClick={() => select(i)}
              >
                <small>{place}</small>
                <b>{v.draft[i] || '–'}</b>
              </button>
            ))}
          </div>
          {mine && (
            <div className="grid grid-cols-5 gap-2">
              {'1234567890'.split('').map((n) => (
                <button
                  className="option"
                  key={n}
                  onClick={async () => {
                    const draft = [...v.draft]
                    draft[at] = n
                    if (await change(draft)) select((at + 1) % 4)
                  }}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {v.options?.map((o) => (
            <button
              className="option"
              aria-pressed={v.draft.includes(o)}
              disabled={!mine}
              key={o}
              onClick={() =>
                change(
                  v.lock === 2
                    ? [o]
                    : v.draft.includes(o)
                      ? v.draft.filter((x) => x !== o)
                      : [...v.draft, o],
                )
              }
            >
              {v.lock === 2 ? 'Tin ' : ''}
              {o}
            </button>
          ))}
        </div>
      )}
      {mine && (
        <div className="row">
          <button className="text-button" onClick={clear}>
            Clear
          </button>
          <button
            className="primary grow"
            disabled={v.lock === 2 ? !v.draft.length : v.draft.filter(Boolean).length !== 4}
            onClick={() => act('check')}
          >
            {['Check order', 'Check digits', 'Check tin'][v.lock]}
          </button>
        </div>
      )}
      {v.wrong && (
        <p className="notice">Nearly there. Read the clues together and try again. No points lost!</p>
      )}
      {v.hint && <p className="notice">{v.hint}</p>}
      <div className="row">
        {!v.hint && (
          <button className="text-button" onClick={() => act('hint')}>
            Hint
          </button>
        )}
        <button
          className="text-button"
          onClick={() =>
            confirm('Show the solution to everyone and open this lock?') &&
            act('reveal', { confirm: true })
          }
        >
          Reveal solution
        </button>
      </div>
    </section>
  )
}
export function Mystery({ v, act }: Props) {
  const current = v.mine.find((k) => !v.read.includes(k))
  const [reread, set] = useState<Slot>()
  const card = reread && v.read.includes(reread) ? reread : current
  return (
    <>
      <span className="eyebrow">Lock {v.lock + 1} / 3</span>
      <h2>{['Postcards', 'Four digits', 'Four tea tins'][v.lock]}</h2>
      {v.order && <p className="notice">Stamp order · {v.order.join(' → ')}</p>}
      {v.note && <strong className="notice">{v.note}</strong>}
      {v.phase === 'cards' ? (
        <>
          <p>
            {v.read.length} of 4 cards read. Still needed ·{' '}
            {slots
              .filter((k) => !v.read.includes(k))
              .map((k) => nameOf(v, k))
              .join(', ')}
          </p>
          {card ? (
            <section className="paper stack">
              <h3>
                {v.mode === 2 ? 'Pass to ' : ''}
                {nameOf(v, card)}, read aloud
              </h3>
              <Cards v={v} only={card} />
              {card === current ? (
                <button
                  className="primary"
                  onClick={() => {
                    set(undefined)
                    void act('read', { slot: card })
                  }}
                >
                  <Check /> Card read
                </button>
              ) : (
                <button className="secondary" onClick={() => set(undefined)}>
                  Back
                </button>
              )}
            </section>
          ) : (
            <p className="notice">Listen to the remaining clues. You’ll see all four together.</p>
          )}
          {v.mine
            .filter((k) => v.read.includes(k))
            .map((k) => (
              <button className="text-button" key={k} onClick={() => set(k)}>
                Reread {nameOf(v, k)}’s card
              </button>
            ))}
        </>
      ) : (
        <>
          {v.phase === 'solved' ? (
            <section className="paper stack">
              <KeyRound />
              <h2>Lock open!</h2>
              <p>{v.solution}</p>
              <Next v={v} act={act} label={v.lock === 2 ? 'Open display case' : 'Next lock'} />
            </section>
          ) : (
            <Editor v={v} act={act} />
          )}
          <section className="paper stack">
            <h3>All four clues</h3>
            <Cards v={v} />
          </section>
        </>
      )}
    </>
  )
}
export function Wave({ v, act }: Props) {
  const [holding, pass] = useState<Slot>()
  const [pick, set] = useState<number>()
  const who = v.nextPicker,
    result = v.matches[v.turn],
    shared = v.mode === 2
  const waiting = devices(v).filter(
    (d) => !v.seenResult.includes(d) && (result?.picks || v.online.includes(d)),
  )
  if (v.phase === 'pickResult')
    return (
      <>
        <h2>{v.question}</h2>
        {result.picks ? (
          teams.map((side) => (
            <section className="paper stack" key={side}>
              <div className="row">
                <TeamName side={side} />
                <strong>{result.points[side] ? 'Match · +1' : 'Different · 0'}</strong>
              </div>
              {slots
                .filter((k) => team(k) === side)
                .map((k) => (
                  <div className="row" key={k}>
                    <b>{nameOf(v, k)}</b>
                    <span>{v.choices?.[result.picks![k]]}</span>
                  </div>
                ))}
            </section>
          ))
        ) : (
          <p className="notice">Round voided. Choices stayed hidden. No points for either team.</p>
        )}
        {!v.seenResult.includes(v.me) && (
          <button className="secondary" onClick={() => act('seen')}>
            <Check /> Seen results
          </button>
        )}
        {!!waiting.length && <p>Still needed · {waiting.map((d) => deviceName(v, d)).join(', ')}</p>}
        <Next
          v={v}
          act={act}
          label={v.turn === 7 ? 'See results' : 'Next round'}
          disabled={!!waiting.length}
        />
      </>
    )
  return (
    <>
      <div className="row">
        <b>Round {v.turn + 1} / 8</b>
        <b>{v.lockedCount} of 4 locked</b>
      </div>
      {!who ? (
        <p className="notice">Locked. Stay silent until all four have answered.</p>
      ) : shared && holding !== who ? (
        <section className="paper stack">
          <Lock />
          <h2>Pass to {nameOf(v, who)}</h2>
          <p>Private turn. Teammate, look away. No talking or signals.</p>
          <button
            className="primary"
            onClick={() => {
              pass(who)
              set(undefined)
            }}
          >
            I’m {nameOf(v, who)}
          </button>
        </section>
      ) : (
        <section className="paper stack">
          <span className="eyebrow">Private · {nameOf(v, who)}</span>
          <h2>{v.question}</h2>
          <p>Silently choose what your partner will pick.</p>
          {v.choices?.map((c, i) => (
            <button key={i} className="option" aria-pressed={pick === i} onClick={() => set(i)}>
              {c}
            </button>
          ))}
          <button
            className="primary"
            disabled={pick === undefined}
            onClick={async () => {
              if (await act('pick', { slot: who, choice: pick })) {
                set(undefined)
                pass(undefined)
              }
            }}
          >
            <Lock /> Lock answer
          </button>
          <small>Once locked, you can’t edit this pick.</small>
        </section>
      )}
      {v.disconnected && (
        <div className="notice">
          A phone is reconnecting. Wait for it to return.
          {v.host === v.me && (
            <button
              className="text-button"
              onClick={() =>
                confirm(
                  'Void this round for everyone? No choices will be shown and both teams score zero.',
                ) && act('void', { confirm: true })
              }
            >
              Void round
            </button>
          )}
        </div>
      )}
    </>
  )
}
