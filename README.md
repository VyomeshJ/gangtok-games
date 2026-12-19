# Gangtok Games

Four people can play on two shared phones or four separate phones. Use **Browse all 10 games** before creating a room, or **Choose games** in the lobby. Pick one or more in play order. After each game the host can start the next, change the list or finish. To switch mid-game, open **Settings → Leave game & choose another**. A completed replay replaces that game’s score. Leaving an unfinished attempt preserves the previous score.

| Game | Format | Minutes | What you do |
| --- | --- | ---: | --- |
| Café Detectives | Together | 8 | Pool four witness statements and solve four of eight cases. |
| The Secret Trail | Together | 5 | Follow clues across a shuffled map. Collect stamps and decode a destination. |
| Suitcase Shuffle | 2 vs 2 | 4 | Study the bag for 12 seconds, then identify the missing item. |
| Doodle Relay | Together | 8 | Draw, guess, redraw and caption. Compare all four stories at the end. |
| Momo Rush | 2 vs 2 | 5 | Choose a dish in secret. Overbooked dishes score zero. |
| The Lost Red Panda | Together | 12 | Read clue cards, open three locks and recover the souvenir. |
| Silent Cinema | 2 vs 2 | 10 | Act out a film or everyday action without talking. |
| Same Wavelength | 2 vs 2 | 8 | Predict a teammate’s answers. |
| The MG Marg Hunt | 2 vs 2 | 15 | Look for details in your surroundings. |
| Zoom into Gangtok | 2 vs 2 | 15 | Identify objects in each other’s close-ups. |

Times are estimates. All ten games work seated. Only completed team games count towards the total. If you finish both Hunt and Zoom, their original core subtotal stays visible.

## Design notes

The new games use shared clues from [4-H’s group problem-solving activity](https://4h.uada.edu/staff/curriculum-hub/Marvins%20Mystery%20Complete.pdf) and a seated twist on [the Scouts’ clue trail](https://www.scouts.org.uk/activities/clues-for-you/). The memory and drawing activities draw on [Bright Horizons’ disappearing objects](https://www.brighthorizons.com/resources/activity/play/whats-missing-memory-game) and [Lakeshore’s picture and caption relay](https://www.lakeshorelearning.com/resources/free-resources/learning-activities/sillyStoryTelephone/). [An experiment on simultaneous choices in small groups](https://www.sciencedirect.com/science/article/abs/pii/S0378437116303831) inspired the café’s limited portions. All cases, maps, menus and drawing prompts are original to this app.

## Run with Supabase

Use Node.js 24 and npm. The app uses Next.js App Router, strict TypeScript, Tailwind CSS, Supabase Auth, Postgres and Realtime. All phones need internet. Photos stay on the phone.

```sh
npm ci
cp -n .env.example .env.local
```

If this checkout already has a configured `.env.local`, keep it. For a new setup, enter these three values from the same Supabase project under **Connect** and **Project Settings → API Keys**.

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project API URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key |
| `SUPABASE_SECRET_KEY` | Secret key, server only. Keep it out of Git and never add a public prefix. |

For a new project, apply the migration once with the included CLI. Replace the project reference before running.

```sh
npx supabase login
npx supabase db push --remote=YOUR_PROJECT_REF --dry-run
npx supabase db push --remote=YOUR_PROJECT_REF
npx supabase migration list --remote=YOUR_PROJECT_REF
```

In the Supabase dashboard, enable **Authentication → Sign In / Providers → Allow anonymous sign-ins** and save. Leave new signups enabled. Under **Database → Publications**, verify that `supabase_realtime` includes `public.gg_revision`. The migration adds it automatically. Keep the `gangtok` schema private. These steps are already complete on the original Gangtok Games project.

```sh
npm run dev
```

Open [localhost:3000](http://localhost:3000). Use separate browser profiles for separate players. Tabs in one profile share an identity. Room invite links and QR codes use the current origin.

## Verify locally

Start Docker Desktop first. These tests use the local Supabase stack on API port 55321 and database port 55322. The test runner takes keys directly from the local CLI and starts Next.js on port 3417. Stop other Next.js dev processes for this checkout first.

```sh
npm run lint
npm run typecheck
npm test
npm run db:start
npx playwright install chromium
npm run test:e2e
npm run build
npm start
```

With Chrome already installed, `CHROME_CHANNEL=chrome npm run test:e2e` also works. Use `npm run dev:local` to play against Docker, `npx supabase db push` to apply new local migrations, and `npx supabase stop` to stop the local stack. The browser suite includes a real 60-second host disconnect. The tests use independent browser contexts and direct authenticated requests.

## Deploy on Vercel

1. [Import the GitHub repository](https://vercel.com/new) as a Next.js project. Use the repository root and `main` as the production branch. Keep automatic install and build settings.
2. Add the three [environment variables](https://vercel.com/docs/environment-variables) above to Production and trusted Preview environments before building. Mark the secret as sensitive. Use a separate Supabase project for untrusted preview code. Redeploy after changing variables.
3. Click **Deploy**. Open the HTTPS deployment on each phone. For a [protected preview](https://vercel.com/docs/deployment-protection), each player needs access. Share the invite from the same deployment everyone will use. A localhost link only works on the computer running the app.

## Two-phone smoke test

Create a two-phone room on the first phone and enter two names. Scan its QR code on the other phone and enter the other pair. Choose The MG Marg Hunt and Zoom into Gangtok, in that order. Save the selection, check the roster and ready both phones. The host begins the session. Read the rules, ready both again, then start. Save a find and check that the second phone sees only the count. Reload, lock both lists and check the shared review. In Zoom, keep one phone in the gallery while the opposite pair starts the clock. Return to the browser and check the same turn.

## Data and cleanup

The API verifies each bearer token with Supabase Auth. Postgres serializes updates by room revision, rejects late finds and records action IDs for safe retries. Row-level security limits clients to their own membership and active room revisions. Changes trigger uncached, permission-filtered reads. A 12-second refresh also records device activity and catches dropped updates. After a minute away, another player can take over hosting. For lost access, open the invite on the new phone and have the host verify the replacement code in **Room controls**.

Submitted sketches and captions use the existing private room storage. An ordinary sync never returns a draft story. Opening a turn retrieves only the current player’s input, and the four complete strips appear after the last caption. The ten-game update needs no new migration.

Rooms expire after 24 hours without a game update. To physically remove expired game data and old rate counters, run the following in Supabase SQL Editor or schedule it daily with Supabase Cron.

```sql
select public.gg_cleanup();
```

This removes expired rooms, membership, private data and receipts. Anonymous Auth accounts have a [separate lifecycle](https://supabase.com/docs/guides/auth/auth-anonymous). Retain accounts needed by active rooms. Supabase sign-in limits and app-side request limits protect entry. Review Auth abuse protection before broadly advertising a public deployment.
