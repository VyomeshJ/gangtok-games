'use client'
import { useState, useEffect, useRef, useCallback, type FormEvent } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  CloudOff,
  LoaderCircle,
  MountainSnow,
  Settings2,
  Wifi,
  X,
} from 'lucide-react'
import { message, send, supabase, SaveError } from '@/lib/client'
import {
  deviceName,
  games,
  validCode,
  type Action,
  type Payload,
  type View,
  type Guest,
} from '@/lib/game'
import { formNames, Names } from './Home'
import { ExtraGame } from './Extras'
import { catalogue } from '@/lib/collection'
import { styleName } from './Picker'
import { Lobby, LeaveGame, Manage, ScoreStrip, Ready, Rules, Results } from './Shared'
import { Hunt, Review, Timer } from './Hunt'
import { Mystery, Performance, Wave } from './Play'

export type Props = { v: View; act: Action }
type Status = 'Connecting' | 'Synced' | 'Reconnecting' | 'Saving…'
export function RoomClient({ code }: { code: string }) {
  const [room, setRoom] = useState<View | Guest>()
  const [error, fail] = useState(''),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState<Status>('Connecting')
  const [panel, open] = useState<'' | 'menu' | 'rules'>('')
  const [retry, setRetry] = useState<(() => void) | null>(null)
  const latest = useRef<View | Guest | undefined>(undefined),
    submitting = useRef(false)
  const offset = useRef(0)
  const accept = useCallback((data: View | Guest, started: number) => {
    const prior = latest.current
    if (!('guest' in data)) {
      if (
        prior &&
        !('guest' in prior) &&
        (prior.rev > data.rev || (prior.rev === data.rev && prior.now > data.now))
      )
        return
      offset.current = data.now + (Date.now() - started) / 2 - Date.now()
      if (
        !prior ||
        'guest' in prior ||
        prior.phase !== data.phase ||
        prior.turn !== data.turn ||
        prior.game !== data.game
      ) {
        open('')
        window.scrollTo(0, 0)
      }
    }
    latest.current = data
    setRoom(data)
    setStatus('Synced')
  }, [])
  const reading = useRef(false),
    again = useRef(false)
  const sync = useCallback(async () => {
    if (reading.current) {
      again.current = true
      return
    }
    reading.current = true
    do {
      again.current = false
      try {
        const started = Date.now(),
          before = latest.current
        const data = await send('sync', code)
        if (!('guest' in data) || before === latest.current) accept(data, started)
        if (!before || ('guest' in data && data.pin)) fail('')
      } catch (e) {
        setStatus('Reconnecting')
        if (!latest.current || (e instanceof SaveError && !e.retry)) fail(message(e))
        if (e instanceof SaveError && e.status === 404) {
          latest.current = undefined
          setRoom(undefined)
        }
      }
    } while (again.current)
    reading.current = false
  }, [code, accept])
  const connected = room && !('guest' in room) ? room.me : null
  const pending = room && 'guest' in room ? room.pin : null
  useEffect(() => {
    if (!validCode(code)) return
    const refresh = () => {
      if (!document.hidden) void sync()
    }
    const offline = () => setStatus('Reconnecting')
    const init = setTimeout(refresh, 0)
    const interval = setInterval(refresh, pending ? 5000 : 12000)
    window.addEventListener('focus', refresh)
    window.addEventListener('online', refresh)
    window.addEventListener('offline', offline)
    document.addEventListener('visibilitychange', refresh)
    let remove = () => {}
    if (connected) {
      const db = supabase()
      const channel = db
        .channel('gg-' + code + '-' + connected)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'gg_revision', filter: 'code=eq.' + code },
          refresh,
        )
        .subscribe((state) => {
          if (state === 'SUBSCRIBED') refresh()
          if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') offline()
        })
      remove = () => {
        void db.removeChannel(channel)
      }
    }
    return () => {
      clearTimeout(init)
      clearInterval(interval)
      remove()
      window.removeEventListener('focus', refresh)
      window.removeEventListener('online', refresh)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [code, sync, connected, pending])
  const v = room && !('guest' in room) ? room : undefined
  const deadline =
    v?.paused === null &&
    (v.phase === 'hunt' || v.phase === 'study' || (v.game === 2 && v.phase === 'clock' && !v.second))
      ? v.deadline
      : null
  useEffect(() => {
    if (!deadline) return
    const remaining = deadline - Date.now() - offset.current
    const tick = setTimeout(() => void sync(), Math.max(0, remaining) + 180)
    return () => clearTimeout(tick)
  }, [deadline, sync, v?.now])
  async function mutate(op: string, data: Payload, id: ReturnType<typeof crypto.randomUUID>) {
    if (submitting.current) return false
    submitting.current = true
    setBusy(true)
    fail('')
    setRetry(null)
    try {
      const started = Date.now()
      const result = await send(op, code, data, id)
      accept(result, started)
      if (['transfer', 'replace', 'restart', 'resume', 'pause', 'fresh', 'recover'].includes(op))
        open('')
      return true
    } catch (e) {
      fail(message(e))
      if (!(e instanceof SaveError) || e.retry) {
        setStatus('Reconnecting')
        setRetry(() => () => void mutate(op, data, id))
      } else void sync()
      return false
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }
  const act: Action = (op, data = {}) => mutate(op, { ...data, epoch: v?.epoch }, crypto.randomUUID())
  const errorBox = error ? (
    <div className="error-box" role="alert">
      {error}
      {retry && <button onClick={retry}>Retry save</button>}
      <button aria-label="Dismiss" className="icon" onClick={() => fail('')}>
        <X />
      </button>
    </div>
  ) : null
  if (!v) {
    return (
      <main className="landing inner">
        <div className="panorama" />
        <section className="paper form-card stack">
          <Link href="/" className="text-button">
            <ArrowLeft /> Gangtok Games
          </Link>
          {!validCode(code) ? (
            <p>That room code is invalid. Check the link with your host.</p>
          ) : room && 'guest' in room ? (
            <Join guest={room} code={code} act={act} busy={busy} />
          ) : (
            <>
              <h1>{error ? 'Room unavailable' : 'Connecting…'}</h1>
              {!error && <LoaderCircle className="spin" />}
              {error && (
                <button
                  className="secondary"
                  onClick={() => {
                    fail('')
                    void sync()
                  }}
                >
                  Try again
                </button>
              )}
            </>
          )}
          {errorBox}
        </section>
      </main>
    )
  }
  const host = v.me === v.host
  const props = { v, act }
  return (
    <main className="room">
      <header className="top row">
        <button className="brand" onClick={() => open(panel ? '' : 'menu')} aria-label="Room controls">
          <MountainSnow />
          {v.code}
        </button>
        <span className={'sync ' + (status === 'Synced' ? 'good' : '')}>
          {status === 'Synced' ? <Wifi /> : <CloudOff />}
          {busy ? 'Saving…' : status}
        </span>
        <div className="flex gap-1">
          {v.game > 0 && (
            <button
              className="icon"
              onClick={() => open(panel === 'rules' ? '' : 'rules')}
              aria-label="Rules"
            >
              <BookOpen />
            </button>
          )}
          <button
            className="icon relative"
            aria-label="Settings"
            onClick={() => open(panel === 'menu' ? '' : 'menu')}
          >
            <Settings2 />
            {!!v.requests?.length && <i className="badge" />}
          </button>
        </div>
      </header>
      <div className="room-body stack">
        {errorBox}
        {status === 'Reconnecting' && (
          <button className="notice" onClick={() => void sync()}>
            Reconnecting · Tap to retry
          </button>
        )}
        {v.recoverable && (
          <button className="secondary" onClick={() => act('recover')}>
            Host away for 60s · Take over
          </button>
        )}
        {host && !!v.requests?.length && !panel && (
          <button className="notice" onClick={() => open('menu')}>
            Phone replacement requested · Review
          </button>
        )}
        <fieldset disabled={busy} className="stack min-w-0">
          {panel ? (
            <section className="paper stack">
              <div className="row">
                <h2>{panel === 'rules' ? 'How to play' : 'Room controls'}</h2>
                <button className="icon" aria-label="Close" onClick={() => open('')}>
                  <X />
                </button>
              </div>
              {panel === 'rules' ? <Rules v={v} /> : <Manage {...props} />}
              <button className="secondary" onClick={() => open('')}>
                Back to play
              </button>
            </section>
          ) : v.paused !== null ? (
            <section className="paper stack">
              <h1>Game paused</h1>
              <p>{deviceName(v, v.host)} can resume when you’re ready.</p>
              {host && (
                <button className="primary" onClick={() => act('resume')}>
                  Resume game
                </button>
              )}
            </section>
          ) : v.phase === 'choose' ? (
            <>
              {' '}
              <h1>What’s next?</h1>
              <Results {...props} />
            </>
          ) : v.phase === 'lobby' ? (
            <Lobby {...props} />
          ) : (
            <>
              <div className="row">
                <span className="eyebrow">
                  {v.phase === 'finish' ? 'Session complete' : v.game ? styleName(v.game) : 'Games'}
                </span>
                <b className="who">
                  {deviceName(v, v.me)}
                  {host ? ' · Host' : ''}
                </b>
              </div>
              <h1>{v.phase === 'finish' ? 'Final scores' : games[v.game]}</h1>
              {v.game !== 0 &&
                catalogue[v.game].kind === 'Teams' &&
                !['result', 'finish', 'rules', 'hunt'].includes(v.phase) && <ScoreStrip v={v} />}
              {v.deadline && <Timer v={v} offset={offset} />}
              {v.phase === 'rules' ? (
                <>
                  <section className="paper stack">
                    <Rules v={v} />
                  </section>
                  <Ready {...props} />
                  {host && <LeaveGame {...props} />}
                </>
              ) : v.phase === 'result' || v.phase === 'finish' ? (
                <Results {...props} />
              ) : v.phase === 'hunt' ? (
                <Hunt {...props} />
              ) : v.phase === 'review' ? (
                <Review {...props} />
              ) : v.game >= 6 ? (
                <ExtraGame {...props} offset={offset} key={v.epoch} />
              ) : v.game === 3 ? (
                <Mystery {...props} />
              ) : v.game === 5 ? (
                <Wave key={v.turn} {...props} />
              ) : (
                <Performance key={v.turn} {...props} />
              )}
            </>
          )}
        </fieldset>
        {!panel && v.phase !== 'lobby' && v.game !== 0 && (
          <div className="row bottom-bar">
            <button className="text-button" onClick={() => open('rules')}>
              <BookOpen /> Rules
            </button>
            {host && v.paused === null && v.phase !== 'finish' ? (
              <button className="text-button" onClick={() => act('pause')}>
                Pause game
              </button>
            ) : (
              <button className="text-button" onClick={() => open('menu')}>
                Players
              </button>
            )}
          </div>
        )}
      </div>
    </main>
  )
}
function Join({ guest, code, act, busy }: { guest: Guest; code: string; act: Action; busy: boolean }) {
  const [replace, change] = useState(guest.full)
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    if (replace) void act('request', { label: f.get('name') })
    else void act('join', { names: formNames(f) })
  }
  return (
    <>
      <span className="eyebrow">Room {code}</span>
      {guest.pin ? (
        <>
          <h1>Show your host</h1>
          <strong className="room-code">{guest.pin}</strong>
          <p>
            Ask the host to match this code in Room controls and choose the old phone. This request
            expires in five minutes.
          </p>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          <h1>{replace ? 'Replace a phone' : 'Join room'}</h1>
          {guest.full && (
            <p className="notice">
              This room is full or already playing. Only an existing player can return.
            </p>
          )}
          <p>
            {replace
              ? 'Lost access? Ask the host to approve this phone for your existing seat.'
              : guest.mode === 2
                ? 'One phone for your pair. Enter both names.'
                : 'One phone each. Pick a name everyone knows.'}
          </p>
          <Names pair={!replace && guest.mode === 2} />
          <button disabled={busy} className="primary">
            {replace ? 'Request replacement' : 'Join room'}
            <ChevronRight />
          </button>
          {!guest.full && (
            <button className="text-button" type="button" onClick={() => change(!replace)}>
              {replace ? 'Join as a new player' : 'Replacing a lost phone?'}
            </button>
          )}
        </form>
      )}
    </>
  )
}
