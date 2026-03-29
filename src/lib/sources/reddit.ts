export type RawSignal = {
  title: string;
  source: string;
  url: string | null;
  raw_score: number;
};

export async function fetchReddit(): Promise<RawSignal[]> {
  try {
    const res = await fetch(
      'https://www.reddit.com/r/technology+artificial+programming.json?limit=15',
      {
        headers: { 'User-Agent': 'TrendPilot/1.0' },
        next: { revalidate: 0 },
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    const children = data?.data?.children || [];
    return children.map((child: { data: { title: string; score: number; url: string; permalink: string } }) => ({
      title: child.data.title,
      source: 'reddit',
      url: child.data.url || `https://reddit.com${child.data.permalink}`,
      raw_score: child.data.score || 0,
    }));
  } catch (e) {
    console.error('Reddit fetch error:', e);
    return [];
  }
}
