import { cases } from '../server/extraContent'
import { games, type Playable } from '../lib/game'
import { expect, test, type Page, type Browser } from '@playwright/test'
const button = (p: Page, name: string | RegExp) =>
  p.getByRole('button', { name, exact: typeof name === 'string' })
const tap = async (p: Page, name: string | RegExp) => button(p, name).click()
const visible = async (p: Page, needle: string) =>
  expect(p.getByText(needle, { exact: true }).first()).toBeVisible()
async function fits(p: Page) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
}
async function phone(browser: Browser) {
  const page = await browser.newPage({
    viewport: { width: 360, height: 740 },
    isMobile: true,
    hasTouch: true,
  })
  page.on('dialog', (d) => void d.accept(d.type() === 'prompt' ? 'Reviewed together' : undefined))
  return page
}
async function room(browser: Browser, n: 2 | 4) {
  const pages = await Promise.all(Array.from({ length: n }, () => phone(browser)))
  const h = pages[0]
  await h.goto('/')
  await fits(h)
  await tap(h, 'Create room')
  if (n === 2) await tap(h, /2 phones/)
  await h.getByLabel('Your name').fill('मीरा')
  if (n === 2) await h.getByLabel('Teammate’s name').fill('Dev')
  await tap(h, 'Create room')
  await visible(h, 'Gather your team')
  await expect(h.locator('.share svg').first()).toBeVisible()
  const url = h.url(),
    code = url.split('/').pop()!
  expect(code).toMatch(/^[A-HJKMNP-Z2-9]{6}$/)
  await Promise.all(
    pages.slice(1).map(async (p, i) => {
      if (i === 0) {
        await p.goto('/')
        await tap(p, 'Join room')
        await p.getByLabel('Room code').fill(code.toLowerCase())
        await tap(p, 'Continue')
      } else await p.goto(url)
      await p.getByLabel('Your name').fill(['Arun', 'Nina', 'Ravi'][i])
      if (n === 2) await p.getByLabel('Teammate’s name').fill('Sam')
      await tap(p, 'Join room')
      await visible(p, 'Gather your team')
    }),
  )
  await visible(h, '4 / 4 players')
  await Promise.all(pages.map(fits))
  return pages
}
async function selectGames(p: Page, list: Playable[]) {
  await tap(p, 'Choose games')
  for (const game of list) await tap(p, games[game])
  await tap(p, 'Save selection')
  await expect(button(p, 'Change games')).toBeVisible()
}
async function ready(ps: Page[], lobby = false) {
  await Promise.all(ps.map((p) => tap(p, /^(We’re ready|Ready)$/)))
  await tap(ps[0], lobby ? 'Begin session' : 'Start game')
}
async function find(p: Page, clue: RegExp, what: string) {
  await tap(p, clue)
  await p.getByLabel('What did you find and where?').fill(what)
  await tap(p, 'Save find')
  await expect(button(p, 'Save find')).toHaveCount(0)
}
test('four phones share team evidence, cap concurrent edits and recover a missing host', async ({
  browser,
}) => {
  const ps = await room(browser, 4)
  const h = ps[0]
  const late = await phone(browser)
  await late.goto(h.url())
  await visible(late, 'Replace a phone')
  await h.getByText('Change teams').click()
  for (const [title, op] of [
    ['Shuffle players', 'shuffle'],
    ['Swap seats', 'swap'],
  ]) {
    const reply = h.waitForResponse(
      (r) => r.url().endsWith('/api/room') && r.request().postDataJSON()?.op === op,
    )
    await tap(h, title)
    const { people } = await (await reply).json()
    const roster = ['P1', 'P2', 'E1', 'E2'].map((k) => people[k].name)
    await Promise.all(ps.map((p) => expect(p.locator('.seat b')).toHaveText(roster)))
  }
  await selectGames(h, [1])
  await ready(ps, true)
  await ready(ps)
  await Promise.all(ps.map((p) => visible(p, 'Hunt together')))
  await expect(h.locator('.timer')).toBeVisible()
  const side = await h.locator('.notice strong').innerText()
  const partner = (
    await Promise.all(
      ps.slice(1).map(async (p) => ({ p, spotter: await p.locator('.notice strong').innerText() })),
    )
  ).find((x) => x.spotter === side)!.p
  const opponents = ps.filter((p) => p !== partner && p !== h)
  await Promise.all([
    find(h, /A street lamp/, 'secret lantern on left'),
    find(partner, /A leaf or flower/, 'rose on wrapper'),
  ])
  await expect(partner.locator('.found')).toHaveCount(2)
  await expect(opponents[0].locator('.found')).toHaveCount(0)
  await tap(partner, /A street lamp/)
  await expect(partner.getByLabel('What did you find and where?')).toHaveValue('secret lantern on left')
  await tap(partner, /A street lamp/)
  for (const [i, clue] of [/two identical/, /repeating pattern/, /in print/].entries())
    await find(h, clue, 'sign ' + i)
  await Promise.all(
    [h, partner].map(async (p, i) => {
      await tap(p, i ? /knitted/ : /reflection/)
      await p.getByLabel('What did you find and where?').fill('final ' + i)
      await tap(p, 'Save find')
    }),
  )
  await expect(h.locator('.found')).toHaveCount(6)
  await expect(partner.locator('.found')).toHaveCount(6)
  await h.context().setOffline(true)
  await expect(button(opponents[0], /Take over/)).toBeVisible({ timeout: 85000 })
  await tap(opponents[0], /Take over/)
  await expect(opponents[0].locator('.who')).toContainText('Host')
  await h.context().setOffline(false)
  await expect(h.locator('.who')).not.toContainText('Host')
  await late.getByLabel('Your name').fill('new phone')
  await tap(late, 'Request replacement')
  await visible(late, 'Show your host')
  await tap(opponents[0], /Phone replacement requested/)
  await tap(opponents[0], /Approve new phone/)
  await expect(late.locator('.timer')).toBeVisible({ timeout: 11000 })
  await Promise.all([...ps, late].map((p) => p.close()))
})
test('two shared phones complete the five games with live results, gallery return and hidden passes', async ({
  browser,
}) => {
  const ps = await room(browser, 2),
    [h, e] = ps
  await selectGames(h, [1, 2, 3, 4, 5])
  await ready(ps, true)
  await ready(ps)
  await find(h, /mountain shape/, 'peak on a menu')
  await find(e, /mountain shape/, 'peak on a sign')
  await find(h, /another animal/, 'cat on a label')
  await Promise.all(ps.map((p) => tap(p, /Lock .* finds/)))
  await visible(e, 'Compare finds')
  await expect(e.getByText('Shared', { exact: true })).toHaveCount(2)
  await button(h, 'Exclude find').first().click()
  await visible(e, 'Excluded · Reviewed together')
  await tap(h, 'Restore find')
  await visible(e, 'Restored · Reviewed together')
  await tap(h, 'Finish review')
  await tap(h, /Next · Zoom/)
  await ready(ps)
  for (let i = 0; i < 8; i++) {
    const actor = ps[i % 2],
      ref = ps[1 - (i % 2)]
    await expect(button(actor, 'Photo ready')).toBeVisible()
    if (i === 0) {
      await actor.goto('about:blank')
      await tap(ref, /Start 20 seconds/)
      await actor.goBack()
      await visible(actor, 'Close-up')
      await tap(ref, /First miss/)
      await visible(actor, 'Zoom out now')
      await tap(ref, /Second guess ·/)
      await tap(ref, /Undo \/ correct/)
      await tap(ref, /First guess ·/)
      await expect(h.getByText(/corrected 1 → 3/)).toBeVisible()
    } else {
      await tap(actor, 'Photo ready')
      await tap(ref, /Start 20 seconds/)
      await tap(ref, /First guess ·/)
    }
    await tap(h, i < 7 ? 'Next turn' : 'See results')
  }
  await visible(e, 'Pine leads')
  await expect(h.locator('tr.total')).toContainText('1613')
  await tap(h, /Next · The Lost/)
  await ready(ps)
  for (let lock = 0; lock < 3; lock++) {
    await Promise.all(
      ps.map(async (p) => {
        await tap(p, 'Card read')
        await tap(p, 'Card read')
      }),
    )
    const editor = lock === 2 ? e : h
    await visible(editor, 'Your turn to edit')
    await fits(editor)
    if (!lock) {
      for (const place of ['Lal Bazaar', 'MG Marg', 'Tadong', 'Deorali']) await tap(editor, place)
      await tap(editor, 'Check order')
    } else if (lock === 1) {
      for (const n of '4258') await tap(editor, n)
      await tap(editor, 'Check digits')
    } else {
      await tap(editor, 'Tin C')
      await tap(editor, 'Check tin')
    }
    await visible(h, 'Lock open!')
    await tap(h, lock < 2 ? 'Next lock' : 'Open display case')
  }
  await visible(e, 'You found the pin!')
  await tap(h, 'Next · Silent Cinema')
  await ready(ps)
  for (let i = 0; i < 8; i++) {
    const actor = ps[i % 2],
      ref = ps[1 - (i % 2)]
    await tap(actor, 'Reveal prompt')
    if (i === 0) {
      await tap(actor, /Skip once/)
      await tap(actor, 'Reveal prompt')
    }
    await expect(button(actor, 'Hide & signal ready')).toBeVisible()
    const secret = await actor.locator('section h2').last().innerText()
    expect(await ref.locator('body').innerText()).not.toContain(secret)
    await tap(actor, 'Hide & signal ready')
    await tap(ref, 'Start 45 seconds')
    if (i === 0) {
      await actor.reload()
      await visible(actor, 'Act it out')
      expect(await actor.locator('body').innerText()).not.toContain(secret)
    }
    await tap(ref, /Guessed ·/)
    await expect(h.getByText(secret, { exact: true })).toBeVisible()
    await tap(h, i < 7 ? 'Next turn' : 'See results')
  }
  await tap(h, 'Next · Same Wavelength')
  await ready(ps)
  for (let i = 0; i < 8; i++) {
    await Promise.all(
      ps.map(async (p) => {
        for (let j = 0; j < 2; j++) {
          await tap(p, /^I’m /)
          await p.locator('.option').nth(0).click()
          await tap(p, 'Lock answer')
          if (j === 0) {
            await expect(p.locator('.option')).toHaveCount(0)
            await expect(p.getByText(/Pass to/)).toBeVisible()
          }
        }
        await expect(p.getByText('Match · +1')).toHaveCount(2)
        await tap(p, 'Seen results')
      }),
    )
    await tap(h, i < 7 ? 'Next round' : 'See results')
  }
  await tap(h, 'Finish')
  await visible(e, 'Final scores')
  await expect(e.locator('tr.total').first()).toContainText('1613')
  await expect(e.locator('tr.total').last()).toContainText('Including bonuses')
  await expect(e.locator('tr.total').last()).toContainText('3229')
  await fits(e)
  await tap(h, /New session/)
  await visible(e, '4 / 4 players')
  await Promise.all(ps.map((p) => p.close()))
})

test('browse, filter, remove and reorder before creating a room', async ({ browser }) => {
  const p = await phone(browser)
  await p.goto('/')
  await tap(p, 'Browse all 10 games')
  await expect(p.locator('.game-card')).toHaveCount(10)
  await tap(p, 'Mysteries')
  await expect(p.locator('.game-card')).toHaveCount(3)
  await tap(p, games[6])
  await tap(p, games[7])
  await tap(p, games[6])
  await tap(p, '≤5 min')
  await tap(p, games[10])
  await expect(p.locator('.checkout')).toContainText('2 selected · ~10 min')
  await fits(p)
  await tap(p, 'Continue to room')
  await p.getByLabel('Your name').fill('Kim')
  await tap(p, 'Create room')
  await expect(p.locator('.plan-list span')).toHaveText([games[7], games[10]])
  await p.reload()
  await expect(p.locator('.plan-list span')).toHaveText([games[7], games[10]])
  await p.close()
})

test('shared phones solve the café cases, draw all four stories and make private orders', async ({
  browser,
}) => {
  const ps = await room(browser, 2),
    [h, e] = ps
  await selectGames(h, [6, 9, 10])
  await ready(ps, true)
  await ready(ps)
  for (let i = 0; i < 4; i++) {
    await Promise.all(
      ps.map(async (p) => {
        await expect(p.locator('.testimony')).toHaveCount(1)
        await tap(p, /read the clue/)
        await expect(p.locator('.testimony')).toHaveCount(2)
        await tap(p, /read the clue/)
        await expect(p.locator('.testimony')).toHaveCount(4)
      }),
    )
    const lead = ps[i % 2]
    const title = await lead.locator('.case-file h2').innerText()
    const file = cases.find((c) => c.title === title)!
    await expect(ps[(i + 1) % 2].locator('.answers button:enabled')).toHaveCount(0)
    await tap(lead, file.suspects[file.answer])
    await visible(h, 'Case closed')
    await tap(h, i === 3 ? 'See results' : 'Next case')
  }
  await visible(e, 'Four cases closed!')
  await expect(h.locator('tr.total')).toHaveCount(0)
  await tap(h, 'Next · Doodle Relay')
  await ready(ps)
  for (let i = 0; i < 4; i++) {
    await Promise.all(
      ps.map(async (p, j) => {
        for (let k = 0; k < 2; k++) {
          await tap(p, 'Open my turn')
          if (i % 2 === 0) {
            const pad = p.locator('.pad svg.sketch')
            await expect(pad).toBeVisible()
            await tap(p, 'Blue pen')
            await pad.tap({ position: { x: 80, y: 70 } })
            await expect(pad.locator('polyline')).toHaveCount(1)
            await tap(p, 'Undo stroke')
            await pad.scrollIntoViewIfNeeded()
            const rect = (await pad.boundingBox())!
            await p.mouse.move(rect.x + 40, rect.y + 40)
            await p.mouse.down()
            await p.mouse.move(rect.x + 130, rect.y + 80, { steps: 12 })
            await p.mouse.up()
            await expect(pad.locator('polyline')).toHaveCount(1)
            await fits(p)
            await tap(p, 'Pass drawing')
          } else {
            await expect(p.locator('svg.sketch polyline')).toHaveCount(1)
            await p.getByLabel('What do you see?').fill('Flower ' + i + j + k)
            await tap(p, 'Pass guess')
          }
          if (k === 0) {
            await expect(button(p, 'Open my turn')).toBeVisible()
            await expect(p.locator('svg.sketch')).toHaveCount(0)
            await expect(p.getByLabel('What do you see?')).toHaveCount(0)
          }
        }
      }),
    )
  }
  await expect(e.locator('.story-step')).toHaveCount(4)
  await h.reload()
  for (let i = 0; i < 4; i++) {
    await tap(h, 'Story ' + (i + 1))
    await expect(h.locator('.story-step polyline')).toHaveCount(2)
    await expect(h.locator('.story-step h3')).toHaveCount(2)
  }
  await tap(h, 'Next · Momo Rush')
  await ready(ps)
  for (let i = 0; i < 4; i++) {
    await Promise.all(
      ps.map(async (p) => {
        for (let k = 0; k < 2; k++) {
          await tap(p, 'Show menu')
          await tap(p, /Tea.*Always enough/)
          if (!k) {
            await expect(button(p, 'Show menu')).toBeVisible()
            await expect(p.locator('.dish')).toHaveCount(0)
          }
        }
        await visible(p, 'Orders are in!')
      }),
    )
    await tap(h, i === 3 ? 'See results' : 'Next menu')
  }
  await tap(h, 'Finish')
  await visible(e, 'Final scores')
  await expect(e.locator('tr.total')).toContainText('88')
  await visible(e, 'Shared win!')
  await Promise.all(ps.map((p) => p.close()))
})

test('four separate phones can switch games, follow the map and finish a memory game', async ({
  browser,
}) => {
  const ps = await room(browser, 4),
    h = ps[0]
  await selectGames(h, [4])
  await ready(ps, true)
  await tap(h, 'Leave game & choose another')
  await tap(h, 'Choose games')
  await tap(h, games[7])
  await tap(h, games[8])
  await tap(h, 'Play selection')
  await Promise.all(ps.map((p) => visible(p, games[7])))
  await ready(ps)
  const leaders = new Set<number>()
  for (let i = 0; i < 4; i++) {
    await Promise.all(ps.map((p) => visible(p, 'Stop ' + (i + 1) + ' of 4')))
    await tap(h, 'Get a hint')
    const hint = await h.getByText(/^Try the /).innerText()
    const name = hint.match(/^Try the (\w+)/)![1]
    const leadersNow = await Promise.all(ps.map((p) => button(p, name).isEnabled()))
    expect(leadersNow.filter(Boolean)).toHaveLength(1)
    leaders.add(leadersNow.indexOf(true))
    await tap(ps[leadersNow.indexOf(true)], name)
  }
  expect(leaders.size).toBe(4)
  await visible(h, 'Unscramble the stamps')
  const sort = (s: string) => [...s].sort().join('')
  const letters = sort((await h.locator('.stamps span').allTextContents()).join(''))
  const word = (await h.locator('button.option').allTextContents()).find((s) => sort(s) === letters)!
  await tap(h, word)
  await tap(h, 'See results')
  await tap(h, 'Next · Suitcase Shuffle')
  await ready(ps)
  for (let i = 0; i < 4; i++) {
    await Promise.all(ps.map((p) => visible(p, 'Memorise')))
    const tray = await h.locator('.suitcase .tile').allTextContents()
    expect(tray).toHaveLength(6 + Math.floor(i / 2))
    await Promise.all(
      ps.map((p) => expect(p.getByText('Which item went missing?')).toBeVisible({ timeout: 18000 })),
    )
    const remaining = await h.locator('.suitcase .tile').allTextContents()
    const missing = tray.find((s) => !remaining.includes(s))!
    const reps = await Promise.all(ps.map((p) => button(p, missing).isEnabled()))
    expect(reps.filter(Boolean)).toHaveLength(2)
    await Promise.all(ps.filter((_, j) => reps[j]).map((p) => tap(p, missing)))
    await Promise.all(ps.map((p) => visible(p, missing + ' disappeared!')))
    await fits(h)
    await tap(h, i === 3 ? 'See results' : 'Open next suitcase')
  }
  await tap(h, 'Finish')
  await visible(ps[2], 'Final scores')
  await expect(ps[2].locator('tr.total')).toContainText('44')
  await Promise.all(ps.map((p) => p.close()))
})
