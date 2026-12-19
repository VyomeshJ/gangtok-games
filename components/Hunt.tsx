'use client'
import { useEffect, useState, type RefObject } from 'react'
import { Camera, Check, ChevronDown, Clock, Lock, Plus } from 'lucide-react'
import { deviceName, huntScore, nameOf, team, teams, value, type View, type Find } from '@/lib/game'
import type { Props } from './RoomClient'
import { TeamName } from './Shared'

export function Timer({ v, offset }: { v: View; offset: RefObject<number> }) {
  const [now, set] = useState(v.now)
  useEffect(() => {
    const tick = setInterval(() => set(Date.now() + offset.current), 200)
    return () => clearInterval(tick)
  }, [offset])
  const sec = Math.max(0, Math.ceil((v.deadline! - now) / 1000))
  const label =
    v.phase === 'study'
      ? 'Memorise'
      : v.phase === 'review'
        ? 'Review guide'
        : v.phase === 'hunt'
          ? 'Hunt together'
          : v.game === 4
            ? 'Act it out'
            : v.second
              ? 'Zoom out now'
              : 'Close-up'
  return (
    <div className={'timer ' + (v.second || sec <= 5 ? 'urgent' : '')}>
      <Clock />
      <strong aria-live="polite">
        {sec === 0 && v.phase === 'clock' && !(v.game === 2 && !v.second) ? 'Time’s up' : label}
      </strong>
      <b>
        {Math.floor(sec / 60)}:{String(sec % 60).padStart(2, '0')}
      </b>
    </div>
  )
}
export function Hunt({ v, act }: Props) {
  const [open, edit] = useState<number>()
  const side = team(v.mine[0]),
    list = v.finds ?? [],
    locked = v.locked.includes(side)
  const current = side === 'Pine' ? (list.length < 3 ? 'P1' : 'P2') : list.length < 3 ? 'E1' : 'E2'
  return (
    <>
      <div className="row">
        {teams.map((t) => (
          <div key={t}>
            <TeamName side={t} />{' '}
            <b>
              {v.counts[t]} / 6 {v.locked.includes(t) ? '· Locked' : ''}
            </b>
          </div>
        ))}
      </div>
      <p className="notice">
        {locked ? (
          'Your list is locked. Compare both lists when the other team locks or time runs out.'
        ) : (
          <>
            <strong>
              {list.length >= 3 ? 'Swap spotters · ' : ''}
              {nameOf(v, current)} spots.
            </strong>{' '}
            {list.length === 6
              ? 'Remove a find to change clues.'
              : 'Either teammate can record. Use a different object each time.'}
          </>
        )}
      </p>
      <div className="clue-list">
        {v.clues?.map((text, i) => {
          const id = i + 1,
            found = list.find((f) => f.id === id),
            show = open === id
          return (
            <div className={'clue ' + (found ? 'found' : '')} key={id}>
              <button
                className="clue-toggle"
                aria-expanded={show}
                onClick={() => edit(show ? undefined : id)}
              >
                <span>{found ? <Check /> : String(id).padStart(2, '0')}</span>
                <b>{text}</b>
                <small>
                  {value(id)} pt{value(id) > 1 ? 's' : ''}
                </small>
                {show || found ? <ChevronDown /> : <Plus />}
              </button>
              {show &&
                (locked ? (
                  <p>{found ? found.text + (found.photo ? ' · Photo saved' : '') : 'No find'}</p>
                ) : (
                  <FindForm
                    key={id}
                    v={v}
                    act={act}
                    id={id}
                    found={found}
                    done={() => edit(undefined)}
                  />
                ))}
            </div>
          )
        })}
      </div>
      {!locked && (
        <button
          className="primary"
          onClick={() =>
            confirm(`Lock ${list.length} finds for ${side}? Neither teammate can edit after this.`) &&
            act('lockList', { list: list.map((f) => [f.id, f.text, f.photo]), confirm: true })
          }
        >
          <Lock /> Lock {list.length} of 6 finds
        </button>
      )}
    </>
  )
}
function FindForm({ id, found, done, act }: Props & { id: number; found?: Find; done: () => void }) {
  const [photo, toggle] = useState(!!found?.photo)
  const [original] = useState({ before: found?.text ?? null, wasPhoto: found?.photo ?? false })
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault()
        const text = String(new FormData(e.currentTarget).get('text')).trim()
        if (await act('find', { id, text, photo, ...original })) done()
      }}
    >
      <label>
        {id === 12 ? 'Four printed words in M A R G order' : 'What did you find and where?'}
        <input
          maxLength={160}
          required={!photo || id === 12}
          placeholder={id === 12 ? 'M… A… R… G…' : 'A short description'}
          name="text"
          defaultValue={found?.text}
        />
      </label>
      <label className="check">
        <input type="checkbox" checked={photo} onChange={(e) => toggle(e.target.checked)} /> Photo saved
        on my phone
      </label>
      <button className="primary">Save find</button>
      {found && (
        <button
          type="button"
          className="danger"
          onClick={async () => {
            if (confirm('Remove this find?') && (await act('remove', { id, ...original }))) done()
          }}
        >
          Remove find
        </button>
      )}
    </form>
  )
}
export function Review({ v, act }: Props) {
  const lists = v.lists!,
    scores = huntScore(lists),
    host = v.me === v.host
  return (
    <>
      <h2>Compare finds</h2>
      <p>
        Show photos in person. Shared clues earn 1 each.{' '}
        {host
          ? 'Review disputed clues below. Finish when everyone agrees.'
          : 'The host can review disputed finds.'}
      </p>
      {teams.map((t) => (
        <section className="paper stack" key={t}>
          <div className="row">
            <TeamName side={t} />
            <b>{scores[t]} points</b>
          </div>
          {!lists[t].length && <p>No finds recorded.</p>}
          {lists[t].map((f) => (
            <div className="line" key={f.id}>
              <div className="row">
                <b>
                  Clue {f.id} {scores.shared.includes(f.id) && <mark>Shared</mark>}
                </b>
                <strong>+{scores.points(f)}</strong>
              </div>
              <p>{v.clues?.[f.id - 1]}</p>
              <strong>{f.text}</strong>
              {f.photo && (
                <p className="flex gap-2">
                  <Camera size={19} /> Photo on phone
                </p>
              )}
              {f.reason && (
                <p className="notice">
                  {f.rejected ? 'Excluded' : 'Restored'} · {f.reason}
                </p>
              )}
              {host && (
                <button
                  className="text-button"
                  onClick={() => {
                    const reason = window.prompt(
                      'Give a short reason everyone can see (up to 120 characters).',
                    )
                    if (reason) void act('judge', { id: f.id, team: t, reject: !f.rejected, reason })
                  }}
                >
                  {f.rejected ? 'Restore' : 'Exclude'} find
                </button>
              )}
            </div>
          ))}
        </section>
      ))}
      {host ? (
        <button
          className="primary"
          onClick={() =>
            confirm('Save both scores and finish the review?') && act('reviewDone', { confirm: true })
          }
        >
          Finish review
        </button>
      ) : (
        <p className="notice">{deviceName(v, v.host)} will finish the review.</p>
      )}
    </>
  )
}
