import { sql } from 'drizzle-orm';
import { getDb } from '@/db';

// YouTube's own Shorts cutoff (raised from 60s to 180s in 2024).
const SHORT_MAX_SECONDS = 180;

export type ContentFormat = 'short' | 'long';

function formatFilter(format?: ContentFormat) {
  if (format === 'short') return sql`and g.format = 'short'`;
  if (format === 'long') return sql`and g.format = 'long'`;
  return sql``;
}

// Shared CTE fragment: latest vs. an older snapshot per video, used to derive a views/hour
// growth velocity. toleranceHours is slightly less than the requested window to absorb cron
// scheduling jitter. If no snapshot is that old yet (e.g. a video was only discovered
// recently, or tracking itself is new), falls back to the oldest snapshot available for that
// video instead of excluding it — views_per_hour is still normalized by the actual elapsed
// time between snapshots, so a shorter-than-requested window just yields a noisier estimate
// rather than no estimate at all.
//
// Scoped to English content for now: excludes videos whose YouTube-reported language is
// confirmed non-English. Most videos never have defaultAudioLanguage/defaultLanguage set by
// the uploader, so a null language is treated as "unknown" and kept rather than assumed
// non-English (language is only populated after a video's first refresh cycle — see
// getVideosStats in youtube.ts).
//
// Also exposes a `format` column (short/long/unknown) derived from duration_seconds, which is
// likewise only populated after a video's first refresh cycle — untracked-duration videos
// report 'unknown' and are excluded when a caller filters by format, but still show up
// unfiltered.
function growthCte(toleranceHours: number) {
  const hours = Math.max(1, Math.round(toleranceHours));
  return sql`
    select v.id as video_id, v.channel_id, v.title, v.thumbnail_url, v.published_at,
      v.duration_seconds,
      case
        when v.duration_seconds is null then 'unknown'
        when v.duration_seconds <= ${SHORT_MAX_SECONDS} then 'short'
        else 'long'
      end as format,
      latest.view_count::float8 as views_now,
      latest.captured_at as latest_captured_at,
      prev.view_count::float8 as views_prev,
      prev.captured_at as prev_captured_at,
      case when prev.view_count is null then null
        else (latest.view_count - prev.view_count)::float8
          / greatest(extract(epoch from (latest.captured_at - prev.captured_at)) / 3600.0, 0.5)
      end as views_per_hour
    from videos v
    join lateral (
      select view_count, captured_at from video_snapshots
      where video_id = v.id order by captured_at desc limit 1
    ) latest on true
    left join lateral (
      select view_count, captured_at from video_snapshots
      where video_id = v.id and captured_at <= latest.captured_at - make_interval(hours => ${hours})
      order by captured_at desc limit 1
    ) prev_in_window on true
    left join lateral (
      select view_count, captured_at from video_snapshots
      where video_id = v.id and captured_at < latest.captured_at
      order by captured_at asc limit 1
    ) prev_earliest on true
    left join lateral (
      select
        coalesce(prev_in_window.view_count, prev_earliest.view_count) as view_count,
        coalesce(prev_in_window.captured_at, prev_earliest.captured_at) as captured_at
    ) prev on true
    where v.language is null or v.language ilike 'en%'
  `;
}

const NICHE_TAGS_SUBQUERY = sql`(
  select array_agg(distinct n.slug) from video_niches vn
  join niches n on n.id = vn.niche_id
  where vn.video_id = g.video_id
)`;

export interface GrowingVideo {
  [key: string]: unknown;
  video_id: string;
  title: string;
  thumbnail_url: string | null;
  channel_id: string;
  channel_title: string;
  views_now: number;
  views_per_hour: number;
  published_at: string;
  duration_seconds: number | null;
  format: ContentFormat | 'unknown';
  niche_slugs: string[] | null;
}

export async function getTopGrowingVideos(args: {
  nicheSlug?: string;
  windowHours?: number;
  format?: ContentFormat;
  limit?: number;
}): Promise<GrowingVideo[]> {
  const { nicheSlug, windowHours = 24, format, limit = 10 } = args;
  const db = getDb();
  const tolerance = windowHours - 4;

  const nicheFilter = nicheSlug
    ? sql`and exists (
        select 1 from video_niches vn join niches n on n.id = vn.niche_id
        where vn.video_id = g.video_id and n.slug = ${nicheSlug}
      )`
    : sql``;

  const result = await db.execute<GrowingVideo>(sql`
    with growth as (${growthCte(tolerance)})
    select g.video_id, g.title, g.thumbnail_url, g.channel_id, c.title as channel_title,
      g.views_now, g.views_per_hour, g.published_at, g.duration_seconds, g.format,
      ${NICHE_TAGS_SUBQUERY} as niche_slugs
    from growth g
    join channels c on c.id = g.channel_id
    where g.views_per_hour is not null
    ${nicheFilter}
    ${formatFilter(format)}
    order by g.views_per_hour desc
    limit ${limit}
  `);
  return result.rows;
}

export interface NicheLeaderboardRow {
  [key: string]: unknown;
  slug: string;
  label: string;
  tracked_videos: number;
  avg_views_per_hour: number;
  top_views_per_hour: number;
}

export async function getNicheLeaderboard(args: {
  windowHours?: number;
  format?: ContentFormat;
  limit?: number;
}): Promise<NicheLeaderboardRow[]> {
  const { windowHours = 24, format, limit = 10 } = args;
  const db = getDb();
  const tolerance = windowHours - 4;

  const result = await db.execute<NicheLeaderboardRow>(sql`
    with growth as (${growthCte(tolerance)})
    select n.slug, n.label,
      count(distinct vn.video_id)::int as tracked_videos,
      avg(g.views_per_hour) as avg_views_per_hour,
      max(g.views_per_hour) as top_views_per_hour
    from niches n
    join video_niches vn on vn.niche_id = n.id
    join growth g on g.video_id = vn.video_id
    where g.views_per_hour is not null
    ${formatFilter(format)}
    group by n.id, n.slug, n.label
    order by avg_views_per_hour desc
    limit ${limit}
  `);
  return result.rows;
}

export interface SmallChannelBreakout extends GrowingVideo {
  subscriber_count: number;
}

export async function getSmallChannelBreakouts(args: {
  maxSubscribers?: number;
  windowHours?: number;
  format?: ContentFormat;
  limit?: number;
}): Promise<SmallChannelBreakout[]> {
  const { maxSubscribers = 50000, windowHours = 48, format, limit = 10 } = args;
  const db = getDb();
  const tolerance = windowHours - 4;

  const result = await db.execute<SmallChannelBreakout>(sql`
    with growth as (${growthCte(tolerance)}),
    latest_channel as (
      select distinct on (channel_id) channel_id, subscriber_count::float8 as subscriber_count, captured_at
      from channel_snapshots
      order by channel_id, captured_at desc
    )
    select g.video_id, g.title, g.thumbnail_url, g.channel_id, c.title as channel_title,
      g.views_now, g.views_per_hour, g.published_at, g.duration_seconds, g.format,
      lc.subscriber_count,
      ${NICHE_TAGS_SUBQUERY} as niche_slugs
    from growth g
    join channels c on c.id = g.channel_id
    join latest_channel lc on lc.channel_id = g.channel_id
    where g.views_per_hour is not null
      and lc.subscriber_count > 0
      and lc.subscriber_count <= ${maxSubscribers}
    ${formatFilter(format)}
    order by g.views_per_hour desc
    limit ${limit}
  `);
  return result.rows;
}

export interface NicheMatch {
  [key: string]: unknown;
  slug: string;
  label: string;
}

export async function searchNiches(query: string): Promise<NicheMatch[]> {
  const db = getDb();
  const pattern = `%${query}%`;

  const result = await db.execute<NicheMatch>(sql`
    select slug, label from niches
    where label ilike ${pattern}
      or slug ilike ${pattern}
      or exists (select 1 from unnest(seed_queries) sq where sq ilike ${pattern})
    limit 10
  `);
  return result.rows;
}
