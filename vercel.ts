import type { VercelConfig } from '@vercel/config/v1';

// Vercel Hobby plan only allows each cron entry to fire once per day, so the
// desired multi-times-a-day polling cadence is expressed as several daily
// entries staggered across fixed hours (UTC). See the "YouTube API quota
// strategy" section of the project plan for the unit-budget math.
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
