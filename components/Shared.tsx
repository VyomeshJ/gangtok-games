'use client'
import { useState } from 'react'
import Link from 'next/link'
import { QRCodeSVG } from 'qrcode.react'
import { ArrowRight, Check, Clipboard, Flame, Shuffle, Trees, Trophy, UserRound } from 'lucide-react'
import {
  deviceName,
  devices,
  games,
  nameOf,
  roles,
  score,
  slots,
  team,
  teams,
  themes,
  type View,
  type Team,
  type Slot,
} from '@/lib/game'
import type { Props } from './RoomClient'

export function TeamName({ side }: { side: Team }) {
  return (
    <span className={'team ' + side}>
      {side === 'Pine' ? <Trees /> : <Flame />}
      {side}
    </span>
  )
}
function Players({ v }: { v: View }) {
  return (
    <div className="team-grid">
      {teams.map((side) => (
        <div className={'paper team-panel ' + side} key={side}>
          <TeamName side={side} />
          {slots
            .filter((k) => team(k) === side)
            .map((k) => {
              const p = v.people[k]
              return (
                <div key={k} className="seat">
                  {p ? (
                    <>
                      <b>{p.name}</b>
                      <small>
                        {p.device === v.me ? 'You · ' : ''}
                        {v.host === p.device ? 'Host · ' : ''}
                        {!v.online.includes(p.device)
                          ? 'Reconnecting'
                          : v.ready.includes(p.device) && ['lobby', 'rules'].includes(v.phase)
                            ? '✓ Ready'
                            : 'Connected'}
                      </small>
                    </>
                  ) : (
                    <span className="empty">
                      <UserRound size={16} /> Open seat
                    </span>
                  )}
                </div>
              )
            })}
        </div>
      ))}
    </div>
  )
}
function Share({ v }: { v: View }) {
  const [copied, set] = useState('')
  const url = window.location.origin + '/room/' + v.code
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      set(value)
      setTimeout(() => set(''), 2000)
    } catch {
      window.prompt('Select and copy', value)
    }
  }
  return (
    <div className="paper share">
      <QRCodeSVG value={url} size={116} marginSize={3} title="Scan to join" fgColor="#123f36" />
      <div>
        <span className="eyebrow">Room code</span>
        <button className="room-code" onClick={() => copy(v.code)} aria-label={'Copy code ' + v.code}>
          {v.code}
          {copied === v.code ? <Check /> : <Clipboard />}
        </button>
        <button className="text-button" onClick={() => copy(url)}>
          <Clipboard />
          {copied === url ? 'Link copied' : 'Copy invite link'}
        </button>
      </div>
    </div>
  )
}
export function Lobby({ v, act }: Props) {
  const [from, pick] = useState<Slot>('P1'),
    [to, other] = useState<Slot>('E1')
  const count = Object.keys(v.people).length
  return (
    <>
      <div className="row">
        <span className="eyebrow">Gangtok Games</span>
        <b>{count} / 4 players</b>
      </div>
      <h1>Gather your team</h1>
      <p>
        Scan the QR code or share the link.{' '}
        {v.mode === 2 ? 'Use one phone per pair.' : 'Everyone joins on their own phone.'}
      </p>
      <Share v={v} />
      <Players v={v} />
      {v.mode === 4 && v.me === v.host && count === 4 && (
        <details className="paper">
          <summary>Change teams</summary>
          <div className="stack mt-3">
            <button className="secondary" onClick={() => act('shuffle')}>
              <Shuffle /> Shuffle players
            </button>
            <div className="grid grid-cols-2 gap-2">
              {[from, to].map((slot, i) => (
                <label key={i}>
                  {i ? 'With' : 'Swap'}
                  <select value={slot} onChange={(e) => (i ? other : pick)(e.target.value as Slot)}>
                    {slots.map((k) => (
                      <option key={k} value={k}>
                        {nameOf(v, k)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <button
              className="secondary"
              disabled={from === to}
              onClick={() => act('swap', { from, to })}
            >
              Swap seats
            </button>
            <small>Changing seats clears all ready marks. Teams stay fixed after you begin.</small>
          </div>
        </details>
      )}
      <Ready v={v} act={act} />
    </>
  )
}
export function Ready({ v, act }: Props) {
  const lobby = v.phase === 'lobby'
  const waiting = devices(v)
    .filter((d) => !v.ready.includes(d))
    .map((d) => deviceName(v, d))
  const left = v.mode - devices(v).length
  const isReady = v.ready.includes(v.me),
    host = v.host === v.me
  return (
    <div className="stack">
      {v.game === 4 && (
        <div className="paper stack">
          <b>Category · {v.category}</b>
          {host ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                {['Everyday', 'Bollywood'].map((category) => (
                  <button
                    key={category}
                    className="mode"
                    aria-pressed={v.category === category}
                    onClick={() => act('category', { category })}
                  >
                    {category}
                  </button>
                ))}
              </div>
              <small>Choosing a new category clears ready marks for both pairs.</small>
            </>
          ) : (
            <p>The host picks one category for both teams.</p>
          )}
        </div>
      )}
      <div className="notice">
        <strong>
          {v.ready.length} of {v.mode} phones ready
        </strong>
        <p>
          {left
            ? `Waiting for ${left} more ${left === 1 ? 'phone' : 'phones'} to join.`
            : waiting.length
              ? 'Still needed · ' + waiting.join(', ')
              : host
                ? 'Everyone is ready. You can start.'
                : `${deviceName(v, v.host)} will start.`}
        </p>
      </div>
      {!isReady ? (
        <button className="primary" onClick={() => act('ready')}>
          <Check /> {v.mode === 2 ? 'We’re ready' : 'Ready'}
        </button>
      ) : (
        <button className="secondary" onClick={() => act('unready')}>
          <Check /> Ready · Undo
        </button>
      )}
      {host && (
        <button
          className="primary"
          disabled={!!left || !!waiting.length}
          onClick={() => act(lobby ? 'begin' : 'start')}
        >
          {lobby ? 'Begin session' : 'Start game'} <ArrowRight />
        </button>
      )}
    </div>
  )
}
export function Manage({ v, act }: Props) {
  const [selected, set] = useState('')
  const others = devices(v).filter((d) => d !== v.me),
    host = v.me === v.host
  const target = others.includes(selected) ? selected : others[0]
  return (
    <>
      <Players v={v} />
      <Share v={v} />
      {host ? (
        <>
          {v.game > 0 && v.phase !== 'finish' && (
            <>
              <button className="secondary" onClick={() => act(v.paused !== null ? 'resume' : 'pause')}>
                {v.paused !== null ? 'Resume' : 'Pause'} game
              </button>
              <button
                className="danger"
                onClick={() =>
                  confirm(
                    `Restart ${games[v.game]}? Its scores and progress will be cleared. Other games stay as they are.`,
                  ) && act('restart', { confirm: true })
                }
              >
                Restart this game
              </button>
            </>
          )}
          {!!others.length && (
            <>
              <label>
                Choose another phone
                <select value={target} onChange={(e) => set(e.target.value)}>
                  {others.map((d) => (
                    <option value={d} key={d}>
                      {deviceName(v, d)}
                    </option>
                  ))}
                </select>
              </label>
              <button
                className="secondary"
                onClick={() =>
                  confirm('Make ' + deviceName(v, target) + ' the host?') &&
                  act('transfer', { device: target, confirm: true })
                }
              >
                Transfer host
              </button>
              <h3>Replace a lost phone</h3>
              <p>
                Open the invite on the new phone and request replacement. Match its code in person before
                approving. The old phone loses access.
              </p>
              {v.requests?.map((q) => (
                <button
                  className="danger"
                  key={q.pin}
                  onClick={() =>
                    confirm(
                      `Move ${deviceName(v, target)} to ${q.label}’s phone (${q.pin})? The previous phone will lose access.`,
                    ) && act('replace', { pin: q.pin, device: target, confirm: true })
                  }
                >
                  Approve {q.label} · {q.pin}
                </button>
              ))}
            </>
          )}
        </>
      ) : (
        <p>
          {deviceName(v, v.host)} is hosting. If their phone stays disconnected for a minute, you can
          take over.
        </p>
      )}
      <Link className="text-button" href="/">
        Back to home
      </Link>
      <small>Keep your link. This browser will remember your place until the room expires.</small>
    </>
  )
}
const rules = [
  [],
  [
    '15 min · 2 vs 2',
    'Find up to six different clues from the same list of twelve. One person spots, the other records. Swap after three finds.',
    'Start at a comfortable bench on MG Marg, perhaps near the Red Panda statue. Stay in sight and within 50 steps. No roads or stairs. In rain or crowds, use a café table, menu, packets or the view from your seat.',
    'Use existing objects once each. Skip anything missing. No staging, web searches, purchases or involving strangers. Avoid faces in photos.',
    'Both teammates can edit until your pair locks or 10 minutes run out. Show any photos in person. Compare for about 5 minutes, then the host finishes the review.',
    'Unique finds earn their listed points. Both find a mountain logo? You each get 1. Only Pine finds an animal? Pine gets 3. Rejected finds score 0. Maximum 16 per pair.',
  ],
  [
    'About 15 min · 8 turns',
    'Your teammate must name a photo from a close-up. Each player shows twice. The other pair keeps time and scores.',
    'Choose a trip photo or take a nearby picture. No repeats. Pinch to zoom in your gallery. For example, show a close-up of a buckle and ask for “a backpack”. The picture stays on your phone.',
    'Say “ready” when the detail is prepared. The referee starts 20 seconds for one spoken guess. On a miss or the cue “Zoom out now”, zoom halfway out. Give one last guess in 10 seconds. Reveal the original in person.',
    'A specific answer like “a cable car” counts. “Something red” does not. The referee records 3 for the first guess, 1 for the second or 0 for a miss, even if the clock has just ended. Maximum 12 each.',
  ],
  [
    '10–15 min · All together',
    'In this made-up story, a postcard seller on MG Marg hid a red panda souvenir pin in a display case. Open all three locks together, right from your seats.',
    'Read your card aloud. On a shared phone, take turns. Then compare all four clues and help the named editor enter your answer. Everyone can see the draft.',
    'For example, if a clue says “the blue cup came first”, put that cup at the start. Everything you need is on screen. Use a hint or reveal the answer if you get stuck.',
    'No clock, penalties or points. Try as often as you like. Open the last lock for a shared win.',
  ],
  [
    'About 10 min · 8 turns',
    'Act out a film title or everyday action while seated. Only your teammate guesses aloud. The other team keeps time and scores.',
    'Keep the prompt private. Sharing a phone? Pass to the actor, look away, then hide the prompt before passing back. For example, pretend to open an umbrella in the rain.',
    'Stay silent. No mouthing, spelling letters, pointing at text or props. Fingers can show word count. Multiple guesses and one free skip are allowed. The 45-second clock keeps running.',
    'The referee records 2 for a correct guess in time or 0 for a miss. After eight turns, each pair can have up to 8 bonus points.',
  ],
  [
    'About 8 min · 8 rounds',
    'Both pairs play at once. Choose the answer you think your teammate will choose. Stay silent, with no signals or peeking.',
    'For example, on a rainy afternoon would you pick a book, a nap or a movie? Two naps earn your team a point.',
    'Lock one choice each. You cannot edit it. Sharing a phone? Answer privately and pass it on the neutral screen. All four choices appear together.',
    'No countdown. The host continues after you’ve seen the result. A match earns 1 for the pair, otherwise 0. Both teams can score. Maximum 8 bonus points each.',
  ],
]
export function Rules({ v }: { v: View }) {
  const [duration, ...steps] = rules[v.game]
  return (
    <>
      <span className="eyebrow">{duration}</span>
      <h3>{v.phase === 'rules' ? 'How to play' : games[v.game]}</h3>
      {steps.map((text, i) => (
        <p key={i}>{text}</p>
      ))}
      {v.mode === 2 && (
        <p className="notice">
          One phone per team. Pass it to the named player. Look away whenever the screen says “Private”.
        </p>
      )}
    </>
  )
}
export function ScoreStrip({
  v,
  field,
}: {
  v: View
  field?: 'hunt' | 'core' | 'total' | 'wave' | 'cinema'
}) {
  const part = field ?? (v.game === 4 ? 'cinema' : v.game === 5 ? 'wave' : 'core')
  return (
    <div className="score-strip">
      {teams.map((t) => (
        <div key={t}>
          <TeamName side={t} />
          <b>{score(v, t)[part]}</b>
        </div>
      ))}
    </div>
  )
}
function Leaderboard({ v }: { v: View }) {
  const a = score(v, 'Pine'),
    b = score(v, 'Ember')
  return (
    <section className="paper stack">
      <span className="eyebrow">Core leaderboard</span>
      <h2 className="flex gap-2 items-center">
        <Trophy />
        {a.core === b.core ? 'Shared win!' : a.core > b.core ? 'Pine wins!' : 'Ember wins!'}
      </h2>
      <table>
        <thead>
          <tr>
            <th>Game</th>
            {teams.map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Hunt</td>
            <td>{a.hunt}</td>
            <td>{b.hunt}</td>
          </tr>
          <tr>
            <td>Zoom</td>
            <td>{a.zoom}</td>
            <td>{b.zoom}</td>
          </tr>
          <tr className="total">
            <td>Core total</td>
            <td>{a.core}</td>
            <td>{b.core}</td>
          </tr>
          {v.done.includes(4) && (
            <tr>
              <td>Silent Cinema</td>
              <td>+{a.cinema}</td>
              <td>+{b.cinema}</td>
            </tr>
          )}
          {v.done.includes(5) && (
            <tr>
              <td>Wavelength</td>
              <td>+{a.wave}</td>
              <td>+{b.wave}</td>
            </tr>
          )}
          {(v.done.includes(4) || v.done.includes(5)) && (
            <tr className="total">
              <td>Including bonuses</td>
              <td>{a.total}</td>
              <td>{b.total}</td>
            </tr>
          )}
        </tbody>
      </table>
    </section>
  )
}
export function Results({ v, act }: Props) {
  const host = v.me === v.host
  return (
    <>
      {v.game === 1 ? (
        <section className="paper stack">
          <h2>Hunt complete</h2>
          <ScoreStrip v={v} field="hunt" />
          {teams.map((t) => (
            <p key={t}>
              {t} · {v.lists?.[t].filter((f) => !f.rejected).length} valid finds · +{score(v, t).hunt}{' '}
              points
            </p>
          ))}
        </section>
      ) : (
        <>
          {v.game === 3 && (
            <section className="paper stack text-center celebration">
              <div className="pin" role="img" aria-label="Red panda pin tucked in a woollen scarf" />
              <h2>You found the pin!</h2>
              <p>
                All four of you opened the case. Wrapped in a woollen scarf, the red panda carries a
                note.
              </p>
              <strong>“One Gangtok photo, all four of you this time.”</strong>
              <p>Your core scores stay the same.</p>
            </section>
          )}
          <Leaderboard v={v} />
        </>
      )}
      {(v.game === 2 || v.game === 4) && (
        <details className="paper">
          <summary>All eight turns</summary>
          {(v.game === 2 ? v.zoom : v.cinema).map((r, i) => (
            <div className="line" key={i}>
              <b>
                {i + 1}. {nameOf(v, roles(i).actor)} · +{r.points}
              </b>
              <p>{r.prompt ?? themes[Math.floor(i / 2)]}</p>
              {r.log.map((l, j) => (
                <small key={j}>{l}</small>
              ))}
            </div>
          ))}
        </details>
      )}
      {v.game === 5 && (
        <details className="paper">
          <summary>All eight rounds</summary>
          {v.matches.map((m, i) => (
            <div className="line" key={i}>
              <b>{m.question}</b>
              <p>{m.picks ? `Pine +${m.points.Pine} · Ember +${m.points.Ember}` : 'Voided'}</p>
            </div>
          ))}
        </details>
      )}
      {v.phase === 'finish' ? (
        <>
          <p>Thanks for playing together!</p>
          {host && (
            <button
              className="primary"
              onClick={() =>
                confirm('Clear all results and return to the lobby with the same players?') &&
                act('fresh', { confirm: true })
              }
            >
              New session · Same players
            </button>
          )}
          <Link href="/" className="secondary">
            Back to home
          </Link>
        </>
      ) : !host ? (
        <p className="notice">Waiting for {deviceName(v, v.host)} to continue.</p>
      ) : v.game < 3 ? (
        <button className="primary" onClick={() => act('next')}>
          Next · {games[v.game + 1]}
          <ArrowRight />
        </button>
      ) : (
        <>
          {([4, 5] as const)
            .filter((g) => !v.done.includes(g) && !v.omitted.includes(g))
            .map((game) => (
              <section className="paper stack" key={game}>
                <span className="eyebrow">Optional · {game === 4 ? '10' : '8'} min</span>
                <h3>{games[game]}</h3>
                <p>
                  {game === 4 ? 'Act out films or everyday actions.' : 'Predict your teammate’s choice.'}
                </p>
                <div className="row">
                  <button className="primary grow" onClick={() => act('bonus', { game })}>
                    Play {games[game]}
                  </button>
                  <button className="text-button" onClick={() => act('skipGame', { game })}>
                    Skip
                  </button>
                </div>
              </section>
            ))}
          <button
            className="secondary"
            onClick={() =>
              confirm('Finish this session and show final scores?') && act('finish', { confirm: true })
            }
          >
            Finish
          </button>
        </>
      )}
    </>
  )
}
