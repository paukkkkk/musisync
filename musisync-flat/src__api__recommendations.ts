import type { Track, Vibe } from '../types/music';

export const VIBES: Record<Vibe, { energy: [number, number]; bpm: [number, number]; valence: [number, number] }> = {
  workout: { energy: [0.7, 1], bpm: [120, 180], valence: [0.4, 1] },
  focus:   { energy: [0.2, 0.6], bpm: [70, 120], valence: [0.2, 0.7] },
  chill:   { energy: [0, 0.45], bpm: [60, 110], valence: [0.2, 0.7] },
  party:   { energy: [0.7, 1], bpm: [100, 135], valence: [0.6, 1] },
};

type Taste = { energy: number; valence: number; bpm: number; danceability: number; genres: Map<string, number> };

/** Build a taste vector from listening history (weights = completion ratio). */
export function buildTaste(history: { track: Track; completion: number }[]): Taste {
  const t: Taste = { energy: 0, valence: 0, bpm: 0, danceability: 0, genres: new Map() };
  let w = 0;
  for (const { track, completion } of history) {
    w += completion;
    t.energy += (track.energy ?? 0.5) * completion;
    t.valence += (track.valence ?? 0.5) * completion;
    t.bpm += (track.bpm ?? 110) * completion;
    t.danceability += (track.danceability ?? 0.5) * completion;
    if (track.genre) t.genres.set(track.genre, (t.genres.get(track.genre) ?? 0) + completion);
  }
  w ||= 1;
  return { ...t, energy: t.energy / w, valence: t.valence / w, bpm: t.bpm / w, danceability: t.danceability / w };
}

function similarity(seed: Taste, c: Track): number {
  const d =
    Math.abs((c.energy ?? 0.5) - seed.energy) * 1.2 +
    Math.abs((c.valence ?? 0.5) - seed.valence) +
    Math.abs((c.danceability ?? 0.5) - seed.danceability) * 0.6 +
    Math.min(Math.abs((c.bpm ?? seed.bpm) - seed.bpm) / 60, 1);
  const genreBonus = c.genre && seed.genres.has(c.genre) ? 0.5 : 0;
  return 1 / (1 + d) + genreBonus * 0.25;
}

export function applyVibe(tracks: Track[], vibe: Vibe): Track[] {
  const v = VIBES[vibe];
  const inR = (x: number | undefined, [a, b]: [number, number]) => x === undefined || (x >= a && x <= b);
  return tracks.filter(t => inR(t.energy, v.energy) && inR(t.bpm, v.bpm) && inR(t.valence, v.valence));
}

/** Endless "AI Radio Mix": rank candidates against taste, drop seen, artist-diversify. */
export function radioMix(seeds: Track[], candidates: Track[], seen: Set<string>, size = 25): Track[] {
  const taste = buildTaste(seeds.map(track => ({ track, completion: 1 })));
  const ranked = candidates
    .filter(c => !seen.has(c.id))
    .map(c => ({ c, s: similarity(taste, c) + Math.random() * 0.05 }))
    .sort((a, b) => b.s - a.s);
  const out: Track[] = []; const perArtist = new Map<string, number>();
  for (const { c } of ranked) {
    const n = perArtist.get(c.artist) ?? 0;
    if (n >= 2) continue;
    perArtist.set(c.artist, n + 1); out.push(c);
    if (out.length >= size) break;
  }
  return out;
}

/** Blend: interleave two users' top-ranked picks, favoring overlap. */
export function blend(a: Track[], b: Track[], size = 40): Track[] {
  const ids = new Set(b.map(t => t.id));
  const shared = a.filter(t => ids.has(t.id));
  const out: Track[] = [...shared]; const used = new Set(shared.map(t => t.id));
  for (let i = 0; out.length < size && (i < a.length || i < b.length); i++) {
    for (const t of [a[i], b[i]]) if (t && !used.has(t.id)) { used.add(t.id); out.push(t); }
  }
  return out.slice(0, size);
}
