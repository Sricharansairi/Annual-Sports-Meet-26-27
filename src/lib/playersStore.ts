import { makeId } from './store';
import { isSupabaseConfigured, supabase } from './supabase';

export interface ShowcasePlayer {
  id: string;
  name: string;
  roll_no: string;
  department: string;
  year: string;
  sport: string;
  role: string;
  jersey: string;
  photo_url?: string;
  bio: string;
  highlights: string[];
  trophies: number;
  matches: number;
  is_published: boolean;
  created_at: string;
}

const SHOWCASE_PLAYERS_KEY = 'asm_2026_27_showcase_players_v1';

const DEFAULT_SHOWCASE_PLAYERS: ShowcasePlayer[] = [
  {
    id: 'feat-1',
    name: 'Bharath Kumar',
    roll_no: '25X31A0501',
    department: 'CSE',
    year: '1st',
    sport: 'Cricket',
    role: '',
    jersey: '07',
    bio: 'Led Department of CSE to the 1st Year Cricket (Men) championship title at Lakshya 2026, helping CSE secure the Overall Championship Trophy with 7 titles.',
    highlights: ['Winner — 1st Year Cricket (M) 2026', 'CSE Overall Champions (7 Trophies)'],
    trophies: 2,
    matches: 8,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'feat-2',
    name: 'P. Anusha',
    roll_no: '25X31A05L4',
    department: 'CSE',
    year: '1st',
    sport: 'Kho-Kho',
    role: '',
    jersey: '10',
    bio: 'Anchored the CSE Women Kho-Kho squad to a commanding victory in Lakshya 2026 while also standing out in inter-department Chess competitions.',
    highlights: ['Winner — 1st Year Kho-Kho (W) 2026', 'Standout Player — Chess (W)'],
    trophies: 2,
    matches: 10,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'feat-3',
    name: 'Varsha Goud',
    roll_no: '23X31A7201',
    department: 'AI&DS',
    year: '3rd',
    sport: 'Tug of War',
    role: '',
    jersey: '01',
    bio: 'Core Committee Sports Head and 3rd Year Tug of War (Women) Champion captain, inspiring participation across every department.',
    highlights: ['Winner — 3rd Year Tug of War (W) 2026', 'Core Committee Sports Head'],
    trophies: 3,
    matches: 12,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'feat-4',
    name: 'Shiva',
    roll_no: '23X31A0415',
    department: 'ECE',
    year: '3rd',
    sport: 'Volleyball',
    role: '',
    jersey: '09',
    bio: 'Guided ECE to a thrilling 3rd Year Volleyball (Men) championship finish at Lakshya 2026 against CSE in a packed campus final.',
    highlights: ['Winner — 3rd Year Volleyball (M) 2026', 'Finals Top Scorer'],
    trophies: 1,
    matches: 9,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'feat-5',
    name: 'Ravi',
    roll_no: '23X31A6692',
    department: 'AIML',
    year: '3rd',
    sport: 'Cricket',
    role: '',
    jersey: '18',
    bio: 'Captained AIML to the 3rd Year Cricket (Men) championship trophy at Lakshya 2026, spearheading one of the strongest senior line-ups on campus.',
    highlights: ['Winner — 3rd Year Cricket (M) 2026', 'AIML 3-Trophy Campaign'],
    trophies: 2,
    matches: 11,
    is_published: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'feat-6',
    name: 'Afreen',
    roll_no: '23X31A7214',
    department: 'AI&DS',
    year: '3rd',
    sport: 'Throwball',
    role: '',
    jersey: '05',
    bio: 'Led the AI&DS Women Throwball squad to victory in the 3rd Year finals of Lakshya 2026 with undefeated momentum through the knockout rounds.',
    highlights: ['Winner — 3rd Year Throwball (W) 2026', 'Undefeated Tournament Run'],
    trophies: 1,
    matches: 7,
    is_published: true,
    created_at: new Date().toISOString(),
  },
];

export function loadShowcasePlayers(): ShowcasePlayer[] {
  try {
    const raw = localStorage.getItem(SHOWCASE_PLAYERS_KEY);
    if (!raw) {
      localStorage.setItem(SHOWCASE_PLAYERS_KEY, JSON.stringify(DEFAULT_SHOWCASE_PLAYERS));
      return structuredClone(DEFAULT_SHOWCASE_PLAYERS);
    }
    const parsed = JSON.parse(raw) as ShowcasePlayer[];
    return Array.isArray(parsed) ? parsed : structuredClone(DEFAULT_SHOWCASE_PLAYERS);
  } catch {
    return structuredClone(DEFAULT_SHOWCASE_PLAYERS);
  }
}

export function saveShowcasePlayers(list: ShowcasePlayer[]): void {
  try {
    localStorage.setItem(SHOWCASE_PLAYERS_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn('Could not save showcase players locally:', err);
  }
  if (isSupabaseConfigured && supabase) {
    void Promise.resolve(
      supabase.from('site_settings').update({ showcase_players: list }).eq('id', 'main')
    ).catch(() => {});
  }
}

export async function syncShowcasePlayersFromSupabase(): Promise<ShowcasePlayer[]> {
  if (!isSupabaseConfigured || !supabase) return loadShowcasePlayers();
  try {
    const { data, error } = await supabase
      .from('site_settings')
      .select('showcase_players')
      .eq('id', 'main')
      .maybeSingle();
    if (!error && Array.isArray(data?.showcase_players)) {
      const list = data.showcase_players as ShowcasePlayer[];
      try {
        localStorage.setItem(SHOWCASE_PLAYERS_KEY, JSON.stringify(list));
      } catch {
        // ignore quota errors
      }
      return list;
    }
  } catch {
    // column may not exist yet — fall back cleanly
  }
  return loadShowcasePlayers();
}

export function upsertShowcasePlayer(
  input: Omit<ShowcasePlayer, 'id' | 'created_at'> & { id?: string }
): ShowcasePlayer[] {
  const list = loadShowcasePlayers();
  const saved: ShowcasePlayer = {
    ...input,
    id: input.id || makeId('plyr'),
    created_at: new Date().toISOString(),
  };
  const idx = list.findIndex((p) => p.id === saved.id);
  const next =
    idx >= 0
      ? list.map((p) => (p.id === saved.id ? { ...p, ...saved, created_at: p.created_at } : p))
      : [saved, ...list];
  saveShowcasePlayers(next);
  return next;
}

export function togglePublishShowcasePlayer(id: string): ShowcasePlayer[] {
  const next = loadShowcasePlayers().map((p) =>
    p.id === id ? { ...p, is_published: !p.is_published } : p
  );
  saveShowcasePlayers(next);
  return next;
}

export function deleteShowcasePlayer(id: string): ShowcasePlayer[] {
  const next = loadShowcasePlayers().filter((p) => p.id !== id);
  saveShowcasePlayers(next);
  return next;
}
