'use client'
import { useEffect, useState, type RefObject } from 'react'
import {
  Bell,
  Tent,
  TreePine,
  Sun,
  Moon,
  Coffee,
  KeyRound,
  Leaf,
  Star,
  Camera,
  Backpack,
  Book,
  Umbrella,
  Watch,
  Banana,
  Apple,
  Glasses,
  Scissors,
  Flashlight,
  Brush,
  Headphones,
  Pencil,
  ChefHat,
  Flower2,
  Shell,
  Lightbulb,
  Check,
  ArrowRight,
  Soup,
  CakeSlice,
  Cookie,
  Croissant,
  Sandwich,
  CookingPot,
  Utensils,
} from 'lucide-react'
import { items, landmarks, menu, specials, reward } from '@/lib/collection'
import { deviceName, nameOf, roles, slots, teams, team, type View } from '@/lib/game'
import { Pass, Relay } from './Relay'
import type { Props } from './RoomClient'

const markers = [Bell, Tent, TreePine, Sun, Moon, Coffee, KeyRound, Leaf, Star]
const icons = [
  Camera,
  Backpack,
  Book,
  Umbrella,
  Watch,
  Banana,
  KeyRound,
  Apple,
  Glasses,
  Scissors,
  Coffee,
  Flashlight,
  Brush,
  Headphones,
  Pencil,
  ChefHat,
  Flower2,
  Shell,
]
const dishes = [
  [CookingPot, Utensils, Coffee],
  [CakeSlice, Cookie, Coffee],
  [Croissant, Sandwich, Coffee],
  [CookingPot, Soup, Coffee],
]

function Continue({ v, act }: Props) {
  return v.host === v.me ? (
    <button className="primary" onClick={() => act('continueRound')}>
      {v.turn >= 3
        ? 'See results'
        : v.game === 6
          ? 'Next case'
          : v.game === 8
            ? 'Open next suitcase'
            : 'Next menu'}{' '}
      <ArrowRight />
    </button>
  ) : (
    <p>{deviceName(v, v.host)} will continue.</p>
  )
}
function Assist({ v, act }: Props) {
  return (
    <>
      {v.wrong && (
        <div role="status" className="notice">
          Almost! Compare the clues and try again.
        </div>
      )}
      {v.hint ? (
        <p className="notice">{v.hint}</p>
      ) : (
        <button className="text-button" onClick={() => act('tip')}>
          <Lightbulb />
          Get a hint
        </button>
      )}
    </>
  )
}
function Detectives({ v, act }: Props) {
  const file = v.extra!.caseFile!
  const lead = roles(v.turn).actor
  const next = v.mine.find((k) => !v.read.includes(k))
  const reading = v.phase === 'caseCards'
  return (
    <>
      <section className="paper stack case-file">
        <span className="eyebrow">
          Case {v.turn + 1} of 4 · {v.read.length} clues read
        </span>
        <h2>{file.title}</h2>
        <p>{file.story}</p>
        {v.cards?.map((card) => (
          <div key={card.slot} className="testimony">
            <b>
              {nameOf(v, card.slot)} {v.read.includes(card.slot) ? '✓' : '· Read aloud'}
            </b>
            <p>{card.text}</p>
          </div>
        ))}
        {reading &&
          (next ? (
            <button className="primary" onClick={() => act('testimony', { slot: next })}>
              <Check />
              {nameOf(v, next)} read the clue
            </button>
          ) : (
            <p>Listen to the other witnesses. All clues will appear together.</p>
          ))}
      </section>
      {v.phase === 'caseClosed' ? (
        <>
          <div className="notice">
            <h3>Case closed</h3>
            <p>{v.solution}</p>
          </div>
          <Continue v={v} act={act} />
        </>
      ) : (
        !reading && (
          <>
            <h3>{nameOf(v, lead)} chooses for everyone</h3>
            <Assist v={v} act={act} />
            <div className="answers">
              {file.suspects.map((suspect, i) => (
                <button
                  className="option"
                  disabled={!v.mine.includes(lead)}
                  key={i}
                  onClick={() => act('solve', { choice: i })}
                >
                  {suspect}
                </button>
              ))}
            </div>
          </>
        )
      )}
    </>
  )
}
function Trail({ v, act }: Props) {
  const { board, stamps, clue } = v.extra!
  const lead = roles(v.turn).actor
  return (
    <>
      <div className="row">
        <b>{v.turn === 4 ? 'Final stop' : 'Stop ' + (v.turn + 1) + ' of 4'}</b>
        <div className="stamps">
          {slots.map((k, i) => (
            <span key={k}>{stamps?.[i]?.letter ?? '·'}</span>
          ))}
        </div>
      </div>
      {v.phase === 'destination' ? (
        <>
          <section className="paper stack celebration">
            <h2>You found it!</h2>
            <p>{v.solution}</p>
          </section>
          <Continue v={v} act={act} />
        </>
      ) : (
        <>
          <section className="paper stack">
            <span className="eyebrow">{nameOf(v, lead)} taps for the group</span>
            {v.turn === 4 && <h3>Unscramble the stamps</h3>}
            <p>{clue}</p>
          </section>
          {v.turn < 4 ? (
            <div className="tile-grid trail-map">
              {board?.map((symbol, i) => {
                const Icon = markers[symbol]
                const stamp = stamps?.find((s) => s.cell === i)
                return (
                  <button
                    key={i}
                    className="tile"
                    disabled={!!stamp || !v.mine.includes(lead)}
                    onClick={() => act('solve', { choice: i })}
                  >
                    <Icon />
                    {landmarks[symbol]}
                    {stamp && <b>{stamp.letter}</b>}
                  </button>
                )
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              {v.options?.map((word, i) => (
                <button
                  className="option"
                  disabled={!v.mine.includes(lead)}
                  key={word}
                  onClick={() => act('solve', { choice: i })}
                >
                  {word}
                </button>
              ))}
            </div>
          )}
          <Assist v={v} act={act} />
        </>
      )}
    </>
  )
}
function Item({ item }: { item: number }) {
  const Icon = icons[item]
  return (
    <>
      <Icon />
      {items[item]}
    </>
  )
}
function Suitcase({ tray, highlight }: { tray: number[]; highlight?: number }) {
  return (
    <div className="tile-grid suitcase">
      {tray.map((i) => (
        <div className={'tile ' + (highlight === i ? 'missing' : '')} key={i}>
          <Item item={i} />
        </div>
      ))}
    </div>
  )
}
function Study({ v, offset }: { v: View; offset: RefObject<number> }) {
  const [hidden, hide] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => hide(true), Math.max(0, v.deadline! - Date.now() - offset.current))
    return () => clearTimeout(timer)
  }, [v.deadline, offset])
  // Hide on the local deadline even if the next sync is delayed.
  return hidden ? (
    <p className="notice">Suitcase closed. Getting the choices…</p>
  ) : (
    <>
      <h3>Remember these {v.extra!.tray!.length} things</h3>
      <Suitcase tray={v.extra!.tray!} />
      <p>One item will disappear. Split the list with your partner.</p>
    </>
  )
}
function Recall({ v, act }: Props) {
  const lead = slots.find((k) => team(k) === team(v.mine[0]) && k[1] === String((v.turn % 2) + 1))!
  return (
    <>
      <h3>Which item went missing?</h3>
      <Suitcase tray={v.extra!.tray!} />
      <b>
        {nameOf(v, lead)} locks the answer · {v.lockedCount}/2 pairs
      </b>
      <div className="grid grid-cols-2 gap-2">
        {v.extra?.choices?.map((item) => (
          <button
            key={item}
            className="tile"
            disabled={!v.nextPicker}
            onClick={() => act('commitChoice', { slot: v.nextPicker, choice: item })}
          >
            <Item item={item} />
          </button>
        ))}
      </div>
      {!v.nextPicker && (
        <p className="notice">
          {v.mine.includes(lead)
            ? 'Answer saved. Waiting for the other pair.'
            : 'Discuss the missing item with your teammate.'}
        </p>
      )}
    </>
  )
}
function Rush({ v, act }: Props) {
  const [open, show] = useState(v.mode === 4)
  const slot = v.nextPicker
  if (!slot) return <p className="notice">Order in! Waiting for the others · {v.lockedCount}/4</p>
  if (!open) return <Pass v={v} open={() => show(true)} />
  return (
    <section className="paper stack">
      <span className="eyebrow">Private · {nameOf(v, slot)}</span>
      <h2>Pick one dish</h2>
      <p>Too many orders? Everyone on that dish gets zero.</p>
      {menu.map(({ points, note }, i) => {
        const Icon = dishes[v.turn][i]
        return (
          <button
            className="option dish"
            key={i}
            onClick={() => act('commitChoice', { slot, choice: i })}
          >
            <Icon />
            <span>
              {specials[v.turn][i]}
              <small>{note}</small>
            </span>
            <b>+{points}</b>
          </button>
        )
      })}
      <small>Tap to lock · {v.lockedCount}/4 orders in</small>
    </section>
  )
}
function Reveal({ v, act }: Props) {
  const { picks, points, tray, missing } = v.extra!.reveal!
  return (
    <>
      {tray && missing !== undefined ? (
        <>
          <h2>{items[missing]} disappeared!</h2>
          <Suitcase tray={tray} highlight={missing} />
        </>
      ) : (
        <h2>Orders are in!</h2>
      )}
      <section className="paper stack">
        {teams.map((t) => (
          <div key={t}>
            <div className="row">
              <strong>{t}</strong>
              <b>+{points[t]}</b>
            </div>
            {slots
              .filter((k) => team(k) === t && picks[k] !== undefined)
              .map((k) => {
                const choice = picks[k]!
                const pts = v.game === 10 ? reward(picks, choice) : 0
                return (
                  <div className="row line" key={k}>
                    <span>{nameOf(v, k)}</span>
                    <b>
                      {v.game === 8
                        ? items[choice]
                        : specials[v.turn][choice] + ' · ' + (pts ? '+' + pts : 'Sold out')}
                    </b>
                  </div>
                )
              })}
          </div>
        ))}
      </section>
      <Continue v={v} act={act} />
    </>
  )
}
export function ExtraGame({ v, act, offset }: Props & { offset: RefObject<number> }) {
  if (v.game === 6) return <Detectives v={v} act={act} />
  if (v.game === 7) return <Trail v={v} act={act} />
  if (v.game === 9) return <Relay v={v} act={act} key={v.nextPicker} />
  return (
    <>
      <span className="eyebrow">Round {v.turn + 1} of 4</span>
      {v.phase === 'roundReveal' ? (
        <Reveal v={v} act={act} />
      ) : v.phase === 'study' ? (
        <Study v={v} offset={offset} />
      ) : v.phase === 'recall' ? (
        <Recall v={v} act={act} />
      ) : (
        <Rush v={v} act={act} key={v.nextPicker} />
      )}
    </>
  )
}
