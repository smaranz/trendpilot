import { RawSignal } from './reddit';

export async function fetchHackerNews(): Promise<RawSignal[]> {
  try {
    const idsRes = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json');
    if (!idsRes.ok) return [];
    const ids: number[] = await idsRes.json();
    const top15 = ids.slice(0, 15);

    const items = await Promise.all(
      top15.map(async (id) => {
        const res = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`);
        if (!res.ok) return null;
        return res.json();
      })
    );

    return items
      .filter((item): item is { title: string; score: number; url?: string } => item !== null && item.title)
      .map((item) => ({
        title: item.title,
        source: 'hackernews',
        url: item.url || `https://news.ycombinator.com/item?id=${item.score}`,
        raw_score: item.score || 0,
      }));
  } catch (e) {
    console.error('HackerNews fetch error:', e);
    return [];
  }
}
