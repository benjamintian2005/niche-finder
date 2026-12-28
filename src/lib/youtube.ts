import { decodeEntities } from './html-entities';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

function apiKey(): string {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error('YOUTUBE_API_KEY is not set');
  return key;
}

function chunk<T>(arr: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

// ISO 8601 duration (e.g. "PT4M13S") -> seconds
function parseIsoDuration(iso: string): number {
  const match = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!match) return 0;
  const [, h, m, s] = match;
  return (Number(h) || 0) * 3600 + (Number(m) || 0) * 60 + (Number(s) || 0);
}

export interface SearchResultItem {
  videoId: string;
  channelId: string;
  channelTitle: string;
  title: string;
  thumbnailUrl: string | null;
  publishedAt: string;
}

// search.list — 100 units/call, used for discovery
export async function searchVideos(
  query: string,
  opts: { publishedAfter?: Date; maxResults?: number } = {},
): Promise<SearchResultItem[]> {
  const params = new URLSearchParams({
    key: apiKey(),
    part: 'snippet',
    type: 'video',
    order: 'viewCount',
    q: query,
    maxResults: String(opts.maxResults ?? 50),
    // Scoped to English content for now — biases relevance ranking toward English results.
    // Not a hard filter (YouTube search doesn't offer one); getVideosStats below captures
    // each video's actual defaultAudioLanguage so growth.ts can enforce a real filter.
    relevanceLanguage: 'en',
  });
  if (opts.publishedAfter) {
    params.set('publishedAfter', opts.publishedAfter.toISOString());
  }

  const res = await fetch(`${YOUTUBE_API_BASE}/search?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`YouTube search.list failed: ${res.status} ${await res.text()}`);
  }
  const data: {
    items?: Array<{
      id?: { videoId?: string };
      snippet: {
        channelId: string;
        channelTitle: string;
        title: string;
        publishedAt: string;
        thumbnails?: { medium?: { url: string }; default?: { url: string } };
      };
    }>;
  } = await res.json();

  return (data.items ?? [])
    .filter((item): item is typeof item & { id: { videoId: string } } => Boolean(item.id?.videoId))
    .map((item) => ({
      videoId: item.id.videoId,
      channelId: item.snippet.channelId,
      channelTitle: decodeEntities(item.snippet.channelTitle),
      title: decodeEntities(item.snippet.title),
      thumbnailUrl: item.snippet.thumbnails?.medium?.url ?? item.snippet.thumbnails?.default?.url ?? null,
      publishedAt: item.snippet.publishedAt,
    }));
}

export interface VideoStats {
  videoId: string;
  channelId: string;
  title: string;
  thumbnailUrl: string | null;
  publishedAt: string;
  durationSeconds: number;
  language: string | null;
  viewCount: number;
  likeCount: number | null;
  commentCount: number | null;
}

// videos.list — ~1 unit/call regardless of ids batched (up to 50), used for refresh
export async function getVideosStats(videoIds: string[]): Promise<VideoStats[]> {
  const results: VideoStats[] = [];
  for (const batch of chunk(videoIds, 50)) {
    if (batch.length === 0) continue;
    const params = new URLSearchParams({
      key: apiKey(),
      part: 'snippet,statistics,contentDetails',
      id: batch.join(','),
    });
    const res = await fetch(`${YOUTUBE_API_BASE}/videos?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`YouTube videos.list failed: ${res.status} ${await res.text()}`);
    }
    const data = await res.json();
    for (const item of data.items ?? []) {
      results.push({
        videoId: item.id,
        channelId: item.snippet.channelId,
        title: item.snippet.title,
        thumbnailUrl: item.snippet.thumbnails?.medium?.url ?? item.snippet.thumbnails?.default?.url ?? null,
        publishedAt: item.snippet.publishedAt,
        durationSeconds: parseIsoDuration(item.contentDetails?.duration ?? 'PT0S'),
        language: item.snippet.defaultAudioLanguage ?? item.snippet.defaultLanguage ?? null,
        viewCount: Number(item.statistics?.viewCount ?? 0),
        likeCount: item.statistics?.likeCount != null ? Number(item.statistics.likeCount) : null,
        commentCount: item.statistics?.commentCount != null ? Number(item.statistics.commentCount) : null,
      });
    }
  }
  return results;
}

export interface ChannelStats {
  channelId: string;
  title: string;
  thumbnailUrl: string | null;
  subscriberCount: number;
  viewCount: number | null;
  videoCount: number | null;
}

// channels.list — ~1 unit/call regardless of ids batched (up to 50), used for refresh
export async function getChannelsStats(channelIds: string[]): Promise<ChannelStats[]> {
  const results: ChannelStats[] = [];
  for (const batch of chunk([...new Set(channelIds)], 50)) {
    if (batch.length === 0) continue;
    const params = new URLSearchParams({
      key: apiKey(),
      part: 'snippet,statistics',
      id: batch.join(','),
    });
    const res = await fetch(`${YOUTUBE_API_BASE}/channels?${params.toString()}`);
    if (!res.ok) {
      throw new Error(`YouTube channels.list failed: ${res.status} ${await res.text()}`);
    }
    const data = await res.json();
    for (const item of data.items ?? []) {
      results.push({
        channelId: item.id,
        title: item.snippet.title,
        thumbnailUrl: item.snippet.thumbnails?.medium?.url ?? item.snippet.thumbnails?.default?.url ?? null,
        // hidden if the channel owner opted out of showing subscriber count
        subscriberCount: item.statistics?.hiddenSubscriberCount ? 0 : Number(item.statistics?.subscriberCount ?? 0),
        viewCount: item.statistics?.viewCount != null ? Number(item.statistics.viewCount) : null,
        videoCount: item.statistics?.videoCount != null ? Number(item.statistics.videoCount) : null,
      });
    }
  }
  return results;
}
