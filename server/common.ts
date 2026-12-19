import { randomInt, randomUUID } from 'node:crypto'
import type { PublicState, Phase } from '../lib/game'
export class GameError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function ensure(
  value: unknown,
  message = 'That step has changed. Check your screen and try again.',
  status = 409,
): asserts value {
  if (!value) throw new GameError(message, status)
}
export function clean(value: unknown, max = 28) {
  ensure(
    typeof value === 'string' && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value),
    'Enter plain text.',
    400,
  )
  const text = value.normalize('NFC').trim().replace(/\s+/gu, ' ')
  ensure(
    text && [...text].length <= max && /[\p{L}\p{N}]/u.test(text),
    `Use 1–${max} characters with a letter or number.`,
    400,
  )
  return text
}
export function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
export function transition(s: PublicState, phase: Phase, deadline: number | null = null) {
  s.phase = phase
  s.epoch = randomUUID()
  s.deadline = deadline
  s.paused = null
}
