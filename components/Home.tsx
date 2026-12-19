'use client'
import { useRouter } from 'next/navigation'
import { useState, useRef, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronRight,
  DoorOpen,
  Plus,
  Smartphone,
  UsersRound,
  X,
} from 'lucide-react'
import { Picker } from './Picker'
import { minutes } from '@/lib/collection'
import { validCode, type Playable } from '@/lib/game'
import { message, send, SaveError } from '@/lib/client'

export function Names({ pair }: { pair: boolean }) {
  return (
    <>
      <label>
        Your name
        <input
          name="name"
          autoComplete="given-name"
          placeholder="Enter your name"
          maxLength={28}
          required
        />
      </label>
      {pair && (
        <label>
          Teammate’s name
          <input name="partner" placeholder="Enter their name" maxLength={28} required />
        </label>
      )}
    </>
  )
}
export function formNames(form: FormData) {
  return [form.get('name'), form.get('partner')].filter((n) => n !== null)
}
export function Guide({ close }: { close: () => void }) {
  return (
    <div className="stack">
      <div className="row">
        <h2>How to play</h2>
        <button className="icon" onClick={close} aria-label="Close">
          <X />
        </button>
      </div>
      <p>
        Gather four people. Use one phone each or share one per pair. Everyone plays, including the host.
        Keep the phones online.
      </p>
      <div className="line">
        <strong>1. Pick a game</strong>
        <p>
          Choose any of the ten games. You can also make a list, change your mind between games or stop
          after one.
        </p>
      </div>
      <div className="line">
        <strong>2. Invite the others</strong>
        <p>
          Create a room and share the link, QR code or six-character code. Tap ready on each phone to
          begin.
        </p>
      </div>
      <div className="line">
        <strong>3. Play together</strong>
        <p>
          Read the short rules before each game. Mysteries and drawing are for all four of you. In team
          games, Pine and Ember earn points for the final score.
        </p>
      </div>
      <p>
        Want to switch? The host can leave the current game from Settings. Completed games stay on the
        scoreboard.
      </p>
      <button className="primary" onClick={close}>
        Got it <Check />
      </button>
    </div>
  )
}
export function Home() {
  const router = useRouter()
  const [screen, set] = useState<'home' | 'create' | 'join' | 'guide' | 'pick'>('home')
  const [lineup, plan] = useState<Playable[]>([])
  const [mode, choose] = useState<2 | 4>(4)
  const [code, edit] = useState('')
  const [error, fail] = useState(''),
    [busy, wait] = useState(false)
  const retry = useRef<{ data: string; id: ReturnType<typeof crypto.randomUUID> } | null>(null)
  function back() {
    set('home')
    fail('')
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    fail('')
    if (screen === 'join') {
      if (!validCode(code)) {
        fail('Check the six-character code on the host’s phone.')
        return
      }
      router.push('/room/' + code)
      return
    }
    wait(true)
    const data = {
      mode,
      games: lineup.length ? lineup : undefined,
      names: formNames(new FormData(e.currentTarget)),
    }
    try {
      const value = JSON.stringify(data)
      if (value !== retry.current?.data) retry.current = { data: value, id: crypto.randomUUID() }
      const room = await send('create', '', data, retry.current.id)
      if ('code' in room) router.push('/room/' + room.code)
    } catch (e) {
      if (e instanceof SaveError && !e.retry) retry.current = null
      fail(message(e))
      wait(false)
    }
  }
  return (
    <main className={'landing ' + (screen === 'home' ? '' : 'inner')}>
      <div className="panorama" aria-hidden="true" />
      <div className="flags" aria-hidden="true" />
      {screen === 'home' ? (
        <>
          <header className="home-nav">
            <button className="help" onClick={() => set('guide')}>
              <BookOpen size={19} /> How to play
            </button>
          </header>
          <section className="hero">
            <div className="location">
              <i /> Sikkim, India <i />
            </div>
            <h1>
              Gangtok<span>Games</span>
            </h1>
            <p>A family adventure in the hills</p>
            <div className="choices">
              <button className="primary" onClick={() => set('create')}>
                <Plus />
                Create room
                <ArrowRight />
              </button>
              <button className="secondary" onClick={() => set('join')}>
                <DoorOpen />
                Join room
                <ArrowRight />
              </button>
            </div>
            <div className="details">
              <UsersRound size={18} /> 4 players <b /> <Smartphone size={17} /> 2 or 4 phones
            </div>
            <button className="browse text-button" onClick={() => set('pick')}>
              Browse all 10 games <ArrowRight />
            </button>
          </section>
        </>
      ) : screen === 'pick' ? (
        <section className="collection-page">
          <Picker
            initial={lineup}
            submit="Continue to room"
            close={back}
            save={(list) => {
              plan(list)
              set('create')
              window.scrollTo(0, 0)
            }}
          />
        </section>
      ) : (
        <section className="paper form-card">
          {screen === 'guide' ? (
            <Guide close={back} />
          ) : (
            <form onSubmit={submit} className="stack">
              <button type="button" className="text-button self-start" onClick={back}>
                <ArrowLeft /> Back
              </button>
              <h1>{screen === 'join' ? 'Join room' : 'Create room'}</h1>
              {screen === 'join' ? (
                <>
                  <p>Enter the code on the host’s phone.</p>
                  <label>
                    Room code
                    <input
                      autoCapitalize="characters"
                      autoComplete="off"
                      className="code-field"
                      placeholder="ABC234"
                      value={code}
                      onChange={(e) => edit(e.target.value.toUpperCase().replace(/\s/g, '').slice(0, 6))}
                      required
                    />
                  </label>
                </>
              ) : (
                <>
                  {!!lineup.length && (
                    <p className="notice">
                      {lineup.length} {lineup.length === 1 ? 'game' : 'games'} selected · ~
                      {minutes(lineup)} min. You can edit your list in the room.
                    </p>
                  )}
                  <p>Four players, two teams. How many phones are you using?</p>
                  <div className="grid grid-cols-2 gap-3">
                    {([4, 2] as const).map((n) => (
                      <button
                        type="button"
                        className="mode"
                        aria-pressed={mode === n}
                        key={n}
                        onClick={() => choose(n)}
                      >
                        <span>
                          {n} phones {mode === n && <Check size={17} />}
                        </span>
                        <small>{n === 4 ? 'One each' : 'One per team'}</small>
                      </button>
                    ))}
                  </div>
                  {mode === 2 && (
                    <p className="notice">
                      Stay together as a pair. When a private card appears, pass the phone and look away.
                    </p>
                  )}
                  <Names pair={mode === 2} />
                </>
              )}
              {error && <p role="alert">{error}</p>}
              <button className="primary" disabled={busy}>
                {busy ? 'Creating…' : screen === 'join' ? 'Continue' : 'Create room'}
                <ChevronRight />
              </button>
            </form>
          )}
        </section>
      )}
    </main>
  )
}
