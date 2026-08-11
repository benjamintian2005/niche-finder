'use client';

import type { UIMessage } from 'ai';
import type { GrowingVideo, SmallChannelBreakout, NicheLeaderboardRow } from '@/lib/growth';

interface VideoRow {
  key: string;
  videoId: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string | null;
  viewsNow: number;
  viewsPerHour: number;
  subscriberCount?: number;
  format: 'short' | 'long' | 'unknown';
  nicheSlugs: string[];
  fromTool: string;
}

function formatBadge(format: VideoRow['format']) {
  if (format === 'unknown') return <span className="text-zinc-400">—</span>;
  return (
    <span
      className={
        format === 'short'
          ? 'inline-block rounded px-1.5 py-0.5 text-xs bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300'
          : 'inline-block rounded px-1.5 py-0.5 text-xs bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
      }
    >
      {format === 'short' ? 'Short' : 'Long'}
    </span>
  );
}

interface NicheRow {
  key: string;
  slug: string;
  label: string;
  trackedVideos: number;
  avgViewsPerHour: number;
  topViewsPerHour: number;
}

function formatNumber(n: number | null | undefined): string {
  if (n == null) return '—';
  return Math.round(n).toLocaleString();
}

function extractRows(message: UIMessage | undefined): { videos: VideoRow[]; niches: NicheRow[] } {
  const videos: VideoRow[] = [];
  const niches: NicheRow[] = [];
  if (!message) return { videos, niches };

  for (const part of message.parts) {
    if (!part.type.startsWith('tool-')) continue;
    if (!('state' in part) || part.state !== 'output-available') continue;

    const toolName = part.type.replace(/^tool-/, '');
    const output = (part as { output: unknown }).output;
    if (!Array.isArray(output)) continue;

    if (toolName === 'getTopGrowingVideos' || toolName === 'getSmallChannelBreakouts') {
      for (const row of output as (GrowingVideo | SmallChannelBreakout)[]) {
        videos.push({
          key: `${part.toolCallId}-${row.video_id}`,
          videoId: row.video_id,
          title: row.title,
          channelTitle: row.channel_title,
          thumbnailUrl: row.thumbnail_url ?? null,
          viewsNow: row.views_now,
          viewsPerHour: row.views_per_hour,
          subscriberCount: 'subscriber_count' in row ? (row.subscriber_count as number) : undefined,
          format: row.format,
          nicheSlugs: row.niche_slugs ?? [],
          fromTool: toolName,
        });
      }
    } else if (toolName === 'getNicheLeaderboard') {
      for (const row of output as NicheLeaderboardRow[]) {
        niches.push({
          key: `${part.toolCallId}-${row.slug}`,
          slug: row.slug,
          label: row.label,
          trackedVideos: row.tracked_videos,
          avgViewsPerHour: row.avg_views_per_hour,
          topViewsPerHour: row.top_views_per_hour,
        });
      }
    }
  }

  return { videos, niches };
}

export function SourcesTable({ message }: { message: UIMessage | undefined }) {
  const { videos, niches } = extractRows(message);

  if (videos.length === 0 && niches.length === 0) return null;

  return (
    <div className="w-full max-w-3xl mx-auto mt-6 space-y-6">
      {niches.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
            Niche leaderboard (real tracked data)
          </h3>
          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-900 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Niche</th>
                  <th className="px-3 py-2 font-medium text-right">Tracked videos</th>
                  <th className="px-3 py-2 font-medium text-right">Avg views/hr</th>
                  <th className="px-3 py-2 font-medium text-right">Top views/hr</th>
                </tr>
              </thead>
              <tbody>
                {niches.map((n) => (
                  <tr key={n.key} className="border-t border-zinc-200 dark:border-zinc-800">
                    <td className="px-3 py-2">{n.label}</td>
                    <td className="px-3 py-2 text-right">{n.trackedVideos}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(n.avgViewsPerHour)}</td>
                    <td className="px-3 py-2 text-right">{formatNumber(n.topViewsPerHour)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {videos.length > 0 && (
        <div>
          <h3 className="text-sm font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
            Backing videos (real tracked data)
          </h3>
          <div className="overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800">
            <table className="w-full text-sm">
              <thead className="bg-zinc-50 dark:bg-zinc-900 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Video</th>
                  <th className="px-3 py-2 font-medium">Channel</th>
                  <th className="px-3 py-2 font-medium">Niche</th>
                  <th className="px-3 py-2 font-medium">Format</th>
                  <th className="px-3 py-2 font-medium text-right">Views</th>
                  <th className="px-3 py-2 font-medium text-right">Growth/hr</th>
                  <th className="px-3 py-2 font-medium text-right">Subs</th>
                </tr>
              </thead>
              <tbody>
                {videos.map((v) => (
                  <tr key={v.key} className="border-t border-zinc-200 dark:border-zinc-800 align-top">
                    <td className="px-3 py-2">
                      <a
                        href={`https://www.youtube.com/watch?v=${v.videoId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex gap-2 items-start hover:underline"
                      >
                        {v.thumbnailUrl && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={v.thumbnailUrl} alt="" className="w-16 h-9 object-cover rounded shrink-0" />
                        )}
                        <span className="max-w-xs">{v.title}</span>
                      </a>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">{v.channelTitle}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{v.nicheSlugs.join(', ')}</td>
                    <td className="px-3 py-2 whitespace-nowrap">{formatBadge(v.format)}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">{formatNumber(v.viewsNow)}</td>
                    <td className="px-3 py-2 text-right whitespace-nowrap font-medium text-emerald-600 dark:text-emerald-400">
                      +{formatNumber(v.viewsPerHour)}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      {v.subscriberCount != null ? formatNumber(v.subscriberCount) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
