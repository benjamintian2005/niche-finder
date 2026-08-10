import { tool } from 'ai';
import { z } from 'zod';
import {
  getTopGrowingVideos as queryTopGrowingVideos,
  getNicheLeaderboard as queryNicheLeaderboard,
  getSmallChannelBreakouts as querySmallChannelBreakouts,
  searchNiches as querySearchNiches,
} from '@/lib/growth';

export const getTopGrowingVideos = tool({
  description:
    'Get the videos with the fastest view growth (views/hour), optionally filtered to one tracked niche. Use this for "what is blowing up right now" style questions.',
  inputSchema: z.object({
    nicheSlug: z
      .string()
      .optional()
      .describe('A tracked niche slug to filter by, e.g. "true-crime". Omit to search across all niches.'),
    windowHours: z
      .number()
      .default(24)
      .describe('How far back to compare against to compute growth velocity, in hours.'),
    limit: z.number().default(10).describe('Max number of videos to return.'),
  }),
  execute: async ({ nicheSlug, windowHours, limit }) =>
    queryTopGrowingVideos({ nicheSlug, windowHours, limit }),
});

export const getNicheLeaderboard = tool({
  description:
    'Get a leaderboard of tracked niches ranked by average view growth velocity. Use this for "which niches are trending" style questions.',
  inputSchema: z.object({
    windowHours: z.number().default(24).describe('How far back to compare against, in hours.'),
    limit: z.number().default(10).describe('Max number of niches to return.'),
  }),
  execute: async ({ windowHours, limit }) => queryNicheLeaderboard({ windowHours, limit }),
});

export const getSmallChannelBreakouts = tool({
  description:
    'Find videos from small/low-subscriber channels that are growing fast — a strong signal of a replicable, low-competition niche for a new faceless automation channel.',
  inputSchema: z.object({
    maxSubscribers: z
      .number()
      .default(50000)
      .describe('Only include channels with at most this many subscribers.'),
    windowHours: z.number().default(48).describe('How far back to compare against, in hours.'),
    limit: z.number().default(10).describe('Max number of results to return.'),
  }),
  execute: async ({ maxSubscribers, windowHours, limit }) =>
    querySmallChannelBreakouts({ maxSubscribers, windowHours, limit }),
});

export const searchNiches = tool({
  description:
    'Fuzzy-match a free-text niche description (e.g. "faceless motivational channels") to a tracked niche slug/label. Call this before other tools if the user describes a niche in their own words.',
  inputSchema: z.object({
    query: z.string().describe('Free-text description of the niche to look up.'),
  }),
  execute: async ({ query }) => querySearchNiches(query),
});

export const chatTools = {
  getTopGrowingVideos,
  getNicheLeaderboard,
  getSmallChannelBreakouts,
  searchNiches,
};
