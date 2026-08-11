@AGENTS.md

# Niche Finder

Chat tool for YouTube Automation ("faceless" channel) creators to find trending/low-competition niches from real tracked growth data. See `README.md` for full setup, architecture, and environment variables.

## Architecture

- `src/app/api/cron/collect/route.ts` — cron-driven discovery (finds new videos/channels per niche via YouTube search) and refresh (snapshots current stats for tracked videos/channels). Auth'd via `Authorization: Bearer $CRON_SECRET`.
- `src/lib/youtube.ts` — thin YouTube Data API v3 client (`search.list`, `videos.list`, `channels.list`). Be mindful of quota: `search.list` costs 100 units/call, `videos.list`/`channels.list` cost ~1 unit/call regardless of batch size (up to 50 ids).
- `src/lib/growth.ts` — raw SQL (via Drizzle's `sql` tag) computing views-per-hour growth by comparing the latest snapshot to one from `windowHours` ago. This is the single source of truth for "growth" — never compute it ad hoc elsewhere. Currently scoped to English content only: excludes videos with a confirmed non-English `videos.language` (null/unset is treated as unknown and kept, since most videos never have it set).
- `src/ai/tools.ts` + `src/ai/system-prompt.ts` — AI SDK tools wrapping `growth.ts` queries, and the system prompt enforcing "only state numbers that came from a tool call" for the chat agent in `src/app/api/chat/route.ts`.
- `src/db/schema.ts` — Drizzle schema: `niches`, `channels`, `videos`, `video_niches` (many-to-many), `video_snapshots`, `channel_snapshots`. Growth is derived from snapshot history, so schema changes here have direct implications for `growth.ts`.
- `vercel.ts` — cron schedule (see in-file comment on the Hobby-vs-Pro staggering) and Vercel project config; this is the modern replacement for `vercel.json`.

## Conventions

- Never invent or estimate a metric (views, growth, subscribers) — always route through `src/lib/growth.ts` or `src/lib/youtube.ts`.
- Keep YouTube API quota usage in mind when touching `youtube.ts` or the cron job — prefer batched `videos.list`/`channels.list` calls over additional `search.list` calls.

