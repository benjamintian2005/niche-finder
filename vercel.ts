import type { VercelConfig } from '@vercel/config/v1';

// Vercel Hobby plan only allows each cron entry to fire once per day, so the
// desired multi-times-a-day polling cadence is expressed as several daily
// entries staggered across fixed hours (UTC).
//
// Daily YouTube quota with the 18 seeded niches: discover uses 3 runs x 18
// searches x 100 units = 5,400. Refresh uses 12 runs x at most 108 calls (2,700
// videos and their channels, 50 ids per call) = 1,296. The default limit is 10,000.
//
// On Pro, this collapses to 2 entries:
//   { path: '/api/cron/collect?job=discover', schedule: '0 */8 * * *' }
//   { path: '/api/cron/collect?job=refresh',  schedule: '0 */2 * * *' }

const discoverHours = [2, 10, 18];
const refreshHours = [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22];

export const config: VercelConfig = {
  framework: 'nextjs',
  crons: [
    ...discoverHours.map((h) => ({
      path: '/api/cron/collect?job=discover',
      schedule: `0 ${h} * * *`,
    })),
    ...refreshHours.map((h) => ({
      path: '/api/cron/collect?job=refresh',
      schedule: `0 ${h} * * *`,
    })),
  ],
};
