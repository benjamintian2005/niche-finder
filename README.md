# Niche Finder

A chat-driven research tool for **YouTube Automation ("faceless" AI channel) creators** to find and validate video niches based on real, tracked growth data rather than gut feel.

A cron job continuously discovers and re-samples videos/channels across ~18 faceless-friendly niches (Reddit stories, top 10/facts, motivational, true crime, history, mystery/paranormal, movie recaps, luxury/money, AI/tech news, sleep/ASMR, kids education, life hacks, space/science, psychology facts, finance/investing, conspiracy, celebrity news, faceless reviews). The chat UI, backed by an LLM with tool-calling, answers questions like *"what's blowing up right now?"* or *"what niche should I start a channel in?"* using views-per-hour growth velocity computed from stored snapshot history — never estimated or guessed numbers.

## How it works

- **Discovery** (`GET /api/cron/collect?job=discover`) — searches YouTube for each tracked niche's seed queries and upserts newly-seen channels/videos.
- **Refresh** (`GET /api/cron/collect?job=refresh`) — re-fetches stats (views, likes, subscribers, ...) for the most recently seen videos/channels and appends a snapshot row for each, bounded to the `MAX_TRACKED_VIDEOS` most recent to cap YouTube Data API quota usage.
- **Growth queries** (`src/lib/growth.ts`) — SQL comparing the latest snapshot against one from `windowHours` ago to derive views/hour, used to power the AI chat tools (top growing videos, niche leaderboard, small-channel breakouts, niche search).
- **Chat** (`src/app/api/chat/route.ts`) — a Gemini model (via the AI SDK) with those growth queries exposed as tools, streamed to `src/components/chat-panel.tsx`.

Both cron jobs are scheduled in `vercel.ts`. Vercel Hobby only allows one fire per cron entry per day, so the desired multi-times-a-day cadence is expressed as several staggered daily entries; on Pro this collapses to two entries (`discover` every 8h, `refresh` every 2h) — see the comment in `vercel.ts`.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) + React 19
- [AI SDK](https://ai-sdk.dev) + `@ai-sdk/google` (Gemini) for the chat agent and tool calling
- [Neon](https://neon.tech) Postgres + [Drizzle ORM](https://orm.drizzle.team)
- YouTube Data API v3 for discovery/stats
- Deployed on Vercel (cron jobs configured via `vercel.ts`)

## Getting started

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment variables

Create a `.env.local` with:

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | Neon Postgres connection string |
| `YOUTUBE_API_KEY` | YouTube Data API v3 key |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Google Generative AI (Gemini) API key |
| `CRON_SECRET` | Bearer token required by `/api/cron/collect` |

### 3. Set up the database

```bash
npx drizzle-kit push   # create tables from src/db/schema.ts
npx tsx scripts/seed-niches.ts   # seed the tracked niches
```

### 4. Run the dev server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to use the chat UI. Note that the chat tools will only return results once the cron jobs have collected at least two snapshots per video/channel — trigger them manually while developing:

```bash
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/collect?job=discover"
curl -H "Authorization: Bearer $CRON_SECRET" "http://localhost:3000/api/cron/collect?job=refresh"
```

## Project structure

```
src/
  ai/            system prompt + chat tools (getTopGrowingVideos, getNicheLeaderboard, getSmallChannelBreakouts, searchNiches)
  app/
    api/chat/          streaming chat endpoint
    api/cron/collect/  discover + refresh cron jobs
  components/    chat panel UI, sources table
  db/            Drizzle schema + client
  lib/
    youtube.ts   YouTube Data API client (search, video stats, channel stats)
    growth.ts    growth-velocity SQL queries used by the chat tools
scripts/
  seed-niches.ts seeds the tracked niches table
vercel.ts        cron schedule + Vercel project config
```

## Deploying

Deploy to [Vercel](https://vercel.com/new) and set the same environment variables from step 2 in the project settings. `vercel.ts` registers the cron jobs automatically on deploy.
