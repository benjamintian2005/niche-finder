# Niche Finder

A chat tool that helps creators of faceless YouTube channels (no on-camera host) find niches that are growing. It answers questions like "What is blowing up right now?" or "What niche should I start a channel in?" with view counts it collects itself on a schedule.

Live at [niche-finder-eight.vercel.app](https://niche-finder-eight.vercel.app).

![A question in the chat, a short written answer, and a table of the videos behind it](docs/screenshot.png)

*The real interface with sample data. The videos, channels and numbers in this picture are made up.*

## How it works

1. **Discover.** Three times a day, a job searches YouTube for each of 18 niches (Reddit stories, true crime, history, space and so on) and saves the videos and channels it finds from the last 30 days.
2. **Refresh.** Every two hours, another job records the current views, likes and subscribers of the 2,700 most recently seen videos and their channels. Each run adds a new snapshot and keeps the old ones.
3. **Compare.** SQL queries in `src/lib/growth.ts` compare a video's latest snapshot with an older one to get views per hour. If a video has not been tracked for the whole comparison window, its oldest snapshot is used.
4. **Answer.** A Gemini model picks which of those queries to run and writes a short answer. It is instructed to state only numbers that a query returned.

The tables under each answer are filled from the query results directly, so they don't depend on what the model writes.

### Limits

- It only knows about videos its searches have found, not all of YouTube.
- It leaves out videos whose language is set to something other than English. Videos with no language set are kept.
- A video needs two snapshots before it has a growth figure.

## Tech stack

- [Next.js](https://nextjs.org) (App Router) and React
- [AI SDK](https://ai-sdk.dev) with Gemini for the chat and tool calls
- [Neon](https://neon.tech) Postgres with [Drizzle ORM](https://orm.drizzle.team)
- YouTube Data API v3
- Vercel for hosting and scheduled jobs

## Run it locally

You need Node.js 20.9 or newer, a Neon database, a YouTube Data API key and a Gemini API key.

1. Install the dependencies.

   ```bash
   npm install
   ```

2. Copy the example settings, then fill in the four values in `.env.local`.

   ```bash
   cp .env.example .env.local
   ```

   | Variable | What it is |
   | --- | --- |
   | `DATABASE_URL` | Neon Postgres connection string |
   | `YOUTUBE_API_KEY` | YouTube Data API v3 key |
   | `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini API key |
   | `CRON_SECRET` | Any long random string. The collector only runs when a request sends it. |

3. Create the tables and add the niches.

   ```bash
   npm run db:push
   npm run db:seed
   ```

4. Start the app and open [http://localhost:3000](http://localhost:3000).

   ```bash
   npm run dev
   ```

5. Collect some data. The schedule only runs on Vercel, so call the collector yourself in a second terminal, using the `CRON_SECRET` from your `.env.local`.

   ```bash
   curl -H "Authorization: Bearer YOUR_CRON_SECRET" "http://localhost:3000/api/cron/collect?job=discover"
   curl -H "Authorization: Bearer YOUR_CRON_SECRET" "http://localhost:3000/api/cron/collect?job=refresh"
   ```

   Run `refresh` again an hour or more later. Until there are two snapshots, the chat has no growth to report.

One `discover` run uses about 1,800 units of YouTube's default daily limit of 10,000.

## Project structure

```
src/
  ai/                  system prompt and the four chat tools
  app/
    api/chat/          streams answers to the chat
    api/cron/collect/  discover and refresh jobs
  components/          chat, answer text and tables
  db/                  Drizzle schema and client
  lib/
    growth.ts          growth queries
    youtube.ts         YouTube Data API client
scripts/
  seed-niches.ts       the list of niches and their search terms
vercel.ts              job schedule
```

## Deploy

Import the repository on [Vercel](https://vercel.com/new) and add the same four variables in the project settings. `vercel.ts` sets up the schedule. Each job is listed once per run because Vercel's Hobby plan allows each entry to run only once a day.
