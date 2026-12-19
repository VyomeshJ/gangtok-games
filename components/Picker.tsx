'use client'
import { useState } from 'react'
import {
  ArrowRight,
  BookOpenCheck,
  Camera,
  Clapperboard,
  Clock3,
  Footprints,
  HeartHandshake,
  Map,
  Plus,
  Search,
  PencilLine,
  Soup,
  Luggage,
  X,
} from 'lucide-react'
import { catalogue, library, minutes } from '@/lib/collection'
import { deviceName, games, type Game, type Playable } from '@/lib/game'
import type { Props } from './RoomClient'

const icons = {
  1: Footprints,
  2: Camera,
  3: BookOpenCheck,
  4: Clapperboard,
  5: HeartHandshake,
  6: Search,
  7: Map,
  8: Luggage,
  9: PencilLine,
  10: Soup,
}
export const styleName = (g: Playable) =>
  catalogue[g].kind === 'Teams' ? '2 vs 2' : catalogue[g].kind === 'Mystery' ? 'Mystery' : 'Creative'
const filters = ['All', 'Mysteries', 'Together', '2 vs 2', '≤5 min']
export function Picker({
  initial,
  done = [],
  save,
  close,
  submit,
}: {
  initial: Playable[]
  done?: Game[]
  save: (list: Playable[]) => void
  close?: () => void
  submit: string
}) {
  const [chosen, set] = useState(initial)
  const [filter, show] = useState(0)
  const visible = library.filter((g) => {
    const { kind, time } = catalogue[g]
    return [true, kind === 'Mystery', kind !== 'Teams', kind === 'Teams', time <= 5][filter]
  })
  function toggle(g: Playable) {
    set(chosen.includes(g) ? chosen.filter((id) => id !== g) : [...chosen, g])
  }
  return (
    <div className="stack picker">
      <div className="row">
        <h1>Pick your games</h1>
        {close && (
          <button className="icon" aria-label="Close picker" onClick={close}>
            <X />
          </button>
        )}
      </div>
      <p>Pick one or more in the order you want to play. Tap again to remove.</p>
      <div className="filter-row" aria-label="Game filters">
        {filters.map((label, i) => (
          <button key={label} aria-pressed={filter === i} onClick={() => show(i)}>
            {label}
          </button>
        ))}
      </div>
      <div className="game-list">
        {visible.map((g) => {
          const Icon = icons[g]
          const position = chosen.indexOf(g)
          return (
            <button
              key={g}
              className={'game-card kind-' + catalogue[g].kind}
              aria-label={games[g]}
              aria-pressed={position >= 0}
              onClick={() => toggle(g)}
            >
              <span className="game-art">
                <Icon />
              </span>
              <span className="card-copy">
                <span className="card-meta">
                  {styleName(g)} · {catalogue[g].time} min{' '}
                  {done.includes(g) ? ' · Replay' : g >= 6 ? ' · New' : ''}
                </span>
                <strong>{games[g]}</strong>
                <span>{catalogue[g].hook}</span>
              </span>
              <span className="pick-number">{position >= 0 ? position + 1 : <Plus />}</span>
            </button>
          )
        })}
      </div>
      <div className="checkout">
        <div className="row">
          <b aria-live="polite">
            <Clock3 />
            {chosen.length
              ? chosen.length + ' selected · ~' + minutes(chosen) + ' min'
              : 'Choose a game'}
          </b>
          {!!chosen.length && (
            <button className="text-button" onClick={() => set([])}>
              Clear
            </button>
          )}
        </div>
        {chosen.some((g) => done.includes(g)) && (
          <small>Finishing a replay replaces its previous score.</small>
        )}
        <button className="primary" disabled={!chosen.length} onClick={() => save(chosen)}>
          {submit} <ArrowRight />
        </button>
      </div>
    </div>
  )
}
export function Lineup({ v, act }: Props) {
  const [editing, edit] = useState(false)
  const host = v.me === v.host
  function change(value: boolean) {
    edit(value)
    requestAnimationFrame(() => document.getElementById('lineup')?.scrollIntoView({ block: 'start' }))
  }
  return (
    <section id="lineup" className="stack">
      {host && editing ? (
        <Picker
          initial={v.lineup}
          done={v.done}
          close={() => change(false)}
          submit={v.phase === 'lobby' ? 'Save selection' : 'Play selection'}
          save={async (games) => {
            if (await act('plan', { games })) change(false)
          }}
        />
      ) : (
        <>
          {!!v.lineup.length && (
            <div className="paper plan-list">
              <div className="row">
                <strong>{v.phase === 'lobby' ? 'Your games' : 'Up next'}</strong>
                <small>~{minutes(v.lineup)} min</small>
              </div>
              {v.lineup.map((g, i) => (
                <div className="row" key={g}>
                  <b>{i + 1}</b>
                  <span>{games[g]}</span>
                  {v.done.includes(g) && <small>Replay</small>}
                </div>
              ))}
            </div>
          )}
          {host ? (
            <button className={v.lineup.length ? 'secondary' : 'primary'} onClick={() => change(true)}>
              <Plus />
              {v.lineup.length ? 'Change games' : 'Choose games'}
            </button>
          ) : (
            !v.lineup.length && (
              <p className="notice">{deviceName(v, v.host)} can choose the next game.</p>
            )
          )}
        </>
      )}
    </section>
  )
}
