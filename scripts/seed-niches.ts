import { getDb } from '../src/db';
import { niches } from '../src/db/schema';
import { sql } from 'drizzle-orm';

const SEED_NICHES: { slug: string; label: string; seedQueries: string[] }[] = [
  { slug: 'reddit-stories', label: 'Reddit Stories', seedQueries: ['reddit stories narrated', 'AITA reading'] },
  { slug: 'top10-facts', label: 'Top 10 / Facts', seedQueries: ['top 10 facts', 'did you know facts'] },
  { slug: 'motivational', label: 'Motivational', seedQueries: ['motivational speech compilation', 'morning motivation'] },
  { slug: 'true-crime', label: 'True Crime', seedQueries: ['true crime documentary narrated', 'unsolved case narrated'] },
  { slug: 'history', label: 'History', seedQueries: ['history documentary narration', 'ancient history facts'] },
  { slug: 'mystery-paranormal', label: 'Mystery / Paranormal', seedQueries: ['scary mystery stories', 'paranormal stories narrated'] },
  { slug: 'movie-recaps', label: 'Movie Recaps', seedQueries: ['movie recap explained', 'ending explained'] },
  { slug: 'luxury-money', label: 'Luxury / Money', seedQueries: ['luxury lifestyle billionaire', 'how rich people spend money'] },
  { slug: 'ai-tech-news', label: 'AI / Tech News', seedQueries: ['AI news update', 'artificial intelligence news daily'] },
  { slug: 'sleep-asmr', label: 'Sleep / ASMR', seedQueries: ['sleep stories narrated', 'rain sounds sleep'] },
  { slug: 'kids-education', label: 'Kids Education', seedQueries: ['kids learning video', 'nursery rhymes AI'] },
  { slug: 'life-hacks', label: 'Life Hacks', seedQueries: ['life hacks compilation', 'did you know life hacks'] },
  { slug: 'space-science', label: 'Space / Science', seedQueries: ['space facts narrated', 'universe documentary'] },
  { slug: 'psychology-facts', label: 'Psychology Facts', seedQueries: ['psychology facts video', 'human behavior facts'] },
  { slug: 'finance-investing', label: 'Finance / Investing', seedQueries: ['stock market explained', 'passive income ideas'] },
  { slug: 'conspiracy', label: 'Conspiracy', seedQueries: ['conspiracy theory explained', 'government secrets documentary'] },
  { slug: 'celebrity-news', label: 'Celebrity News', seedQueries: ['celebrity news update', 'celebrity drama explained'] },
  { slug: 'faceless-reviews', label: 'Faceless Reviews', seedQueries: ['tech review voiceover', 'gadget review no face'] },
];

async function main() {
  const db = getDb();

  for (const niche of SEED_NICHES) {
    await db
      .insert(niches)
      .values(niche)
      .onConflictDoUpdate({
        target: niches.slug,
        set: { label: niche.label, seedQueries: niche.seedQueries },
      });
    console.log(`Seeded niche: ${niche.slug}`);
  }

  const count = await db.execute(sql`select count(*)::int as count from niches`);
  console.log(`Done. ${count.rows[0]?.count} niches in DB.`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
