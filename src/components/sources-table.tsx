'use client';

import type { UIMessage } from 'ai';
import { Fragment } from 'react';
import type { GrowingVideo, SmallChannelBreakout, NicheLeaderboardRow } from '@/lib/growth';
import { decodeEntities } from '@/lib/html-entities';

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
}

function formatBadge(format: VideoRow['format']) {
  if (format === 'unknown') return <span className="text-zinc-500 dark:text-zinc-400">—</span>;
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

function formatGrowth(n: number): string {
  const rounded = Math.round(n) || 0; // avoids "-0"
  return rounded > 0 ? `+${formatNumber(rounded)}` : formatNumber(rounded);
}

// "true-crime" -> "true crime"
function nicheName(slug: string): string {
  return slug.replaceAll('-', ' ');
}

function extractRows(message: UIMessage): { videos: VideoRow[]; niches: NicheRow[] } {
  const videos: VideoRow[] = [];
  const niches: NicheRow[] = [];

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
          // Rows saved before searchVideos decoded titles can still be HTML-escaped.
          title: decodeEntities(row.title),
          channelTitle: decodeEntities(row.channel_title),
          thumbnailUrl: row.thumbnail_url ?? null,
          viewsNow: row.views_now,
          viewsPerHour: row.views_per_hour,
          subscriberCount: 'subscriber_count' in row ? (row.subscriber_count as number) : undefined,
          format: row.format,
          nicheSlugs: row.niche_slugs ?? [],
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

const HEADING = 'text-sm font-semibold text-zinc-500 dark:text-zinc-400 mb-2';
const FRAME = 'overflow-x-auto rounded-lg border border-zinc-200 dark:border-zinc-800';
const HEAD_ROW = 'bg-zinc-50 dark:bg-zinc-900 text-left align-bottom';
const NUMBER = 'px-3 py-2 text-right tabular-nums';

function NicheTable({ niches }: { niches: NicheRow[] }) {
  return (
    <div>
      <h2 className={HEADING}>Niche leaderboard</h2>
      <div className={FRAME}>
        <table className="w-full text-sm">
          <thead className={HEAD_ROW}>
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
                <td className={NUMBER}>{formatNumber(n.trackedVideos)}</td>
                <td className={NUMBER}>{formatNumber(n.avgViewsPerHour)}</td>
                <td className={NUMBER}>{formatNumber(n.topViewsPerHour)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// On a phone only the title and growth keep their own columns. The other values move into a
// line under the title so growth, the number people came for, never scrolls out of view.
function VideoTable({ videos }: { videos: VideoRow[] }) {
  const showSubscribers = videos.some((v) => v.subscriberCount != null);

  return (
    <div>
      <h2 className={HEADING}>Videos behind this answer</h2>
      <div className={FRAME}>
        <table className="w-full text-sm">
          <thead className={HEAD_ROW}>
            <tr>
              <th className="px-3 py-2 font-medium">Video</th>
              <th className="px-3 py-2 font-medium max-sm:hidden">Niche</th>
              <th className="px-3 py-2 font-medium max-sm:hidden">Format</th>
              {showSubscribers && <th className="px-3 py-2 font-medium text-right max-sm:hidden">Subscribers</th>}
              <th className="px-3 py-2 font-medium text-right max-sm:hidden">Views</th>
              <th className="px-3 py-2 font-medium text-right whitespace-nowrap">Views/hr</th>
            </tr>
          </thead>
          <tbody>
            {videos.map((v) => {
              const phoneDetails = [
                `${formatNumber(v.viewsNow)} views`,
                v.subscriberCount != null ? `${formatNumber(v.subscriberCount)} subscribers` : null,
                v.format === 'short' ? 'Short' : v.format === 'long' ? 'Long' : null,
                ...v.nicheSlugs.map(nicheName),
              ].filter((detail) => detail !== null);

              return (
                <tr key={v.key} className="border-t border-zinc-200 dark:border-zinc-800 align-top">
                  <td className="px-3 py-2 wrap-anywhere">
                    <a
                      href={`https://www.youtube.com/watch?v=${v.videoId}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex gap-3 items-start"
                    >
                      {v.thumbnailUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={v.thumbnailUrl} alt="" className="mt-0.5 w-16 h-9 object-cover rounded shrink-0" />
                      )}
                      <span>
                        <span className="group-hover:underline">{v.title}</span>
                        <span className="block text-zinc-500 dark:text-zinc-400">{v.channelTitle}</span>
                        <span className="block text-xs mt-1 text-zinc-500 dark:text-zinc-400 sm:hidden">
                          {phoneDetails.map((detail, i) => (
                            <Fragment key={detail}>
                              <span className="whitespace-nowrap">
                                {detail}
                                {i < phoneDetails.length - 1 && ' ·'}
                              </span>{' '}
                            </Fragment>
                          ))}
                        </span>
                      </span>
                    </a>
                  </td>
                  <td className="px-3 py-2 max-sm:hidden">
                    {v.nicheSlugs.map((slug) => (
                      <span key={slug} className="block whitespace-nowrap">
                        {nicheName(slug)}
                      </span>
                    ))}
                  </td>
                  <td className="px-3 py-2 max-sm:hidden">{formatBadge(v.format)}</td>
                  {showSubscribers && (
                    <td className={`${NUMBER} max-sm:hidden`}>{formatNumber(v.subscriberCount)}</td>
                  )}
                  <td className={`${NUMBER} max-sm:hidden`}>{formatNumber(v.viewsNow)}</td>
                  <td
                    className={`${NUMBER} font-medium ${v.viewsPerHour > 0 ? 'text-emerald-700 dark:text-emerald-400' : ''}`}
                  >
                    {formatGrowth(v.viewsPerHour)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SourcesTable({ message }: { message: UIMessage }) {
  const { videos, niches } = extractRows(message);

  if (videos.length === 0 && niches.length === 0) return null;

  return (
    <div className="space-y-6">
      {niches.length > 0 && <NicheTable niches={niches} />}
      {videos.length > 0 && <VideoTable videos={videos} />}
    </div>
  );
}
