import { desc, sql } from 'drizzle-orm';
import { getDb } from '@/db';
import { channels, videos, videoNiches, videoSnapshots, channelSnapshots, niches } from '@/db/schema';
import { searchVideos, getVideosStats, getChannelsStats } from '@/lib/youtube';

// Bounds the refresh batch (and therefore quota cost) regardless of how many
// videos have accumulated across all niches over time.
const MAX_TRACKED_VIDEOS = 2700;
const DISCOVERY_LOOKBACK_DAYS = 30;
const DISCOVERY_MAX_RESULTS = 50;

async function runDiscover() {
  const db = getDb();
  const nicheRows = await db.select().from(niches);
  const publishedAfter = new Date(Date.now() - DISCOVERY_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
  const summary: Array<{ niche: string; discovered?: number; error?: string }> = [];

  for (const niche of nicheRows) {
    try {
      const query = niche.seedQueries.join('|');
      const items = await searchVideos(query, { publishedAfter, maxResults: DISCOVERY_MAX_RESULTS });

      if (items.length > 0) {
        const now = new Date();

        const uniqueChannels = [...new Map(items.map((i) => [i.channelId, i])).values()];
        await db
          .insert(channels)
          .values(uniqueChannels.map((c) => ({ id: c.channelId, title: c.channelTitle, lastSeenAt: now })))
          .onConflictDoUpdate({
            target: channels.id,
            set: { lastSeenAt: now },
          });

        const uniqueVideos = [...new Map(items.map((i) => [i.videoId, i])).values()];
        await db
          .insert(videos)
          .values(
            uniqueVideos.map((v) => ({
              id: v.videoId,
              channelId: v.channelId,
              title: v.title,
              thumbnailUrl: v.thumbnailUrl,
              publishedAt: new Date(v.publishedAt),
              lastSeenAt: now,
            })),
          )
          .onConflictDoUpdate({
            target: videos.id,
            set: { title: sql`excluded.title`, lastSeenAt: now },
          });

        await db
          .insert(videoNiches)
          .values(uniqueVideos.map((v) => ({ videoId: v.videoId, nicheId: niche.id })))
          .onConflictDoNothing();
      }

      summary.push({ niche: niche.slug, discovered: items.length });
    } catch (err) {
      console.error(`[cron/collect] discover failed for niche ${niche.slug}`, err);
      summary.push({ niche: niche.slug, error: String(err) });
    }
    // small delay between calls to avoid bursting YouTube's per-second rate limits
    await new Promise((r) => setTimeout(r, 300));
  }

  return summary;
}

async function runRefresh() {
  const db = getDb();

  const trackedVideos = await db
    .select({ id: videos.id, channelId: videos.channelId })
    .from(videos)
    .orderBy(desc(videos.lastSeenAt))
    .limit(MAX_TRACKED_VIDEOS);

  const videoIds = trackedVideos.map((v) => v.id);
  const channelIds = [...new Set(trackedVideos.map((v) => v.channelId))];

  const [videoStats, channelStats] = await Promise.all([
    getVideosStats(videoIds),
    getChannelsStats(channelIds),
  ]);

  const now = new Date();

  if (videoStats.length > 0) {
    await db.insert(videoSnapshots).values(
      videoStats.map((v) => ({
        videoId: v.videoId,
        capturedAt: now,
        viewCount: v.viewCount,
        likeCount: v.likeCount,
        commentCount: v.commentCount,
      })),
    );
    // keep detected language + duration fresh (used by growth.ts to scope to English/shorts vs long-form)
    await Promise.all(
      videoStats.map((v) =>
        db
          .update(videos)
          .set({ language: v.language, durationSeconds: v.durationSeconds })
          .where(sql`${videos.id} = ${v.videoId}`),
      ),
    );
  }

  if (channelStats.length > 0) {
    await db.insert(channelSnapshots).values(
      channelStats.map((c) => ({
        channelId: c.channelId,
        capturedAt: now,
        subscriberCount: c.subscriberCount,
        viewCount: c.viewCount,
        videoCount: c.videoCount,
      })),
    );
    // keep display metadata (title/thumbnail) fresh
    await Promise.all(
      channelStats.map((c) =>
        db
          .update(channels)
          .set({ title: c.title, thumbnailUrl: c.thumbnailUrl })
          .where(sql`${channels.id} = ${c.channelId}`),
      ),
    );
  }

  return { videosRefreshed: videoStats.length, channelsRefreshed: channelStats.length };
}

export async function GET(req: Request) {
  const auth = req.headers.get('authorization');
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }

  const job = new URL(req.url).searchParams.get('job');

  if (job === 'discover') {
    const summary = await runDiscover();
    return Response.json({ job, summary });
  }

  if (job === 'refresh') {
    const summary = await runRefresh();
    return Response.json({ job, summary });
  }

  return new Response('Unknown job. Use ?job=discover or ?job=refresh', { status: 400 });
}
