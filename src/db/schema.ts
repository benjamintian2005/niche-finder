import {
  pgTable,
  text,
  integer,
  bigint,
  timestamp,
  serial,
  primaryKey,
  index,
} from 'drizzle-orm/pg-core';

export const niches = pgTable('niches', {
  id: serial('id').primaryKey(),
  slug: text('slug').notNull().unique(),
  label: text('label').notNull(),
  seedQueries: text('seed_queries').array().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const channels = pgTable('channels', {
  id: text('id').primaryKey(), // YouTube channelId
  title: text('title').notNull(),
  thumbnailUrl: text('thumbnail_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
});

export const videos = pgTable('videos', {
  id: text('id').primaryKey(), // YouTube videoId
  channelId: text('channel_id')
    .notNull()
    .references(() => channels.id),
  title: text('title').notNull(),
  thumbnailUrl: text('thumbnail_url'),
  publishedAt: timestamp('published_at').notNull(),
  durationSeconds: integer('duration_seconds'),
  // YouTube's defaultAudioLanguage/defaultLanguage (e.g. "en", "en-US"), null if the
  // uploader never set it. Used to scope growth queries to English content — see growth.ts.
  language: text('language'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
});

// many-to-many: a video can surface under multiple niche search queries
export const videoNiches = pgTable(
  'video_niches',
  {
    videoId: text('video_id')
      .notNull()
      .references(() => videos.id),
    nicheId: integer('niche_id')
      .notNull()
      .references(() => niches.id),
  },
  (t) => [primaryKey({ columns: [t.videoId, t.nicheId] })],
);

export const videoSnapshots = pgTable(
  'video_snapshots',
  {
    id: serial('id').primaryKey(),
    videoId: text('video_id')
      .notNull()
      .references(() => videos.id),
    capturedAt: timestamp('captured_at').defaultNow().notNull(),
    viewCount: bigint('view_count', { mode: 'number' }).notNull(),
    likeCount: bigint('like_count', { mode: 'number' }),
    commentCount: bigint('comment_count', { mode: 'number' }),
  },
  (t) => [index('video_snapshots_video_id_captured_at_idx').on(t.videoId, t.capturedAt.desc())],
);

export const channelSnapshots = pgTable(
  'channel_snapshots',
  {
    id: serial('id').primaryKey(),
    channelId: text('channel_id')
      .notNull()
      .references(() => channels.id),
    capturedAt: timestamp('captured_at').defaultNow().notNull(),
    subscriberCount: bigint('subscriber_count', { mode: 'number' }).notNull(),
    viewCount: bigint('view_count', { mode: 'number' }),
    videoCount: integer('video_count'),
  },
  (t) => [
    index('channel_snapshots_channel_id_captured_at_idx').on(t.channelId, t.capturedAt.desc()),
  ],
);
