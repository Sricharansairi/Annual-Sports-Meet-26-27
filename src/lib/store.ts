import { isSupabaseConfigured, supabase } from './supabase';
import { INITIAL_SEED_DATA } from './seedData';
import type {
  AdminNote,
  AppDataState,
  FormQuestion,
  KnowledgeCategory,
  KnowledgeItem,
  Match,
  NewsCategory,
  NewsItem,
  Player,
  SiteSettings,
  Sport,
  Team,
  TeamStatus,
} from '../types';

const STORAGE_KEY = 'asm_2026_27_state_v4';

function useRemoteSupabase(): boolean {
  return isSupabaseConfigured && Boolean(supabase);
}

export function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function loadLocalState(): AppDataState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEED_DATA));
      return structuredClone(INITIAL_SEED_DATA);
    }
    const parsed = JSON.parse(raw) as AppDataState;
    if (!Array.isArray(parsed.adminNotes)) parsed.adminNotes = [];
    if (!Array.isArray(parsed.news)) parsed.news = [];
    if (!Array.isArray(parsed.knowledgeBase)) parsed.knowledgeBase = [];
    // Ensure seeded Sports Review knowledge items are merged in without overwriting user edits
    const existingKbIds = new Set(parsed.knowledgeBase.map((k) => k.id));
    for (const seedKb of INITIAL_SEED_DATA.knowledgeBase) {
      if (!existingKbIds.has(seedKb.id)) {
        parsed.knowledgeBase.push(seedKb);
      }
    }

    parsed.sports = (parsed.sports || []).map((s) => ({
      ...s,
      is_published: typeof s.is_published === 'boolean' ? s.is_published : false,
    }));
    return parsed;
  } catch {
    return structuredClone(INITIAL_SEED_DATA);
  }
}

export function saveLocalState(state: AppDataState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Could not save state to localStorage (storage quota may be full).', err);
    throw new Error(
      'Browser storage is full (5 MB limit). Remove or compress large gallery/news images, or connect Supabase Storage.'
    );
  }
}

export async function fetchAllData(): Promise<AppDataState> {
  if (useRemoteSupabase() && supabase) {
    const [sportsRes, teamsRes, playersRes, matchesRes, notesRes, newsRes, kbRes, settingsRes] =
      await Promise.all([
        supabase.from('sports').select('*').order('name'),
        supabase.from('teams').select('*').order('created_at', { ascending: false }),
        supabase.from('players').select('*').order('name'),
        supabase.from('matches').select('*').order('round_number').order('match_number'),
        supabase
          .from('admin_notes')
          .select('*')
          .order('is_pinned', { ascending: false })
          .order('created_at', { ascending: false }),
        supabase.from('news').select('*').order('created_at', { ascending: false }),
        supabase.from('knowledge_base').select('*').order('created_at', { ascending: false }),
        supabase
          .from('site_settings')
          .select('id,event_title,subtitle,announcement,registration_enabled,gallery_photos,custom_years,custom_departments,custom_pools,form_presets')
          .eq('id', 'main')
          .maybeSingle(),
      ]);

    if (sportsRes.error) throw sportsRes.error;
    if (teamsRes.error) throw teamsRes.error;
    if (playersRes.error) throw playersRes.error;
    if (matchesRes.error) throw matchesRes.error;

    const localFallback = loadLocalState();
    const remoteSettings = settingsRes.data as SiteSettings | null;
    const mergedSettings: SiteSettings = {
      ...(remoteSettings || INITIAL_SEED_DATA.settings),
      gallery_photos:
        remoteSettings?.gallery_photos && remoteSettings.gallery_photos.length > 0
          ? remoteSettings.gallery_photos
          : localFallback.settings.gallery_photos || [],
      custom_years:
        remoteSettings?.custom_years && remoteSettings.custom_years.length > 0
          ? remoteSettings.custom_years
          : localFallback.settings.custom_years,
      custom_departments: Array.isArray(remoteSettings?.custom_departments)
        ? remoteSettings.custom_departments
        : localFallback.settings.custom_departments,
      custom_pools:
        remoteSettings?.custom_pools && remoteSettings.custom_pools.length > 0
          ? remoteSettings.custom_pools
          : localFallback.settings.custom_pools,
      form_presets:
        remoteSettings?.form_presets && remoteSettings.form_presets.length > 0
          ? remoteSettings.form_presets
          : localFallback.settings.form_presets,
    };

    const remoteNews = (newsRes.error ? [] : newsRes.data || []) as NewsItem[];
    return {
      sports: (sportsRes.data || []) as Sport[],
      teams: (teamsRes.data || []) as Team[],
      players: (playersRes.data || []) as Player[],
      matches: (matchesRes.data || []) as Match[],
      adminNotes: (notesRes.error ? [] : notesRes.data || []) as AdminNote[],
      news: remoteNews.length > 0 ? remoteNews : localFallback.news || [],
      knowledgeBase: (kbRes.error ? [] : kbRes.data || []) as KnowledgeItem[],
      settings: mergedSettings,
    };
  }

  return loadLocalState();
}

export async function upsertSport(sport: Omit<Sport, 'id'> & { id?: string }): Promise<Sport> {
  if (useRemoteSupabase() && supabase) {
    const { created_at: _c, id, ...rest } = sport as Sport;
    const { data, error } = id
      ? await supabase.from('sports').update(rest).eq('id', id).select().single()
      : await supabase.from('sports').insert(rest).select().single();
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return data as Sport;
  }

  const state = loadLocalState();
  const saved: Sport = {
    ...sport,
    id: sport.id || makeId('sport'),
    created_at: sport.created_at || new Date().toISOString(),
  };
  const idx = state.sports.findIndex((s) => s.id === saved.id);
  if (idx >= 0) state.sports[idx] = saved;
  else state.sports.push(saved);
  saveLocalState(state);
  return saved;
}

export async function deleteSport(sportId: string): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('sports').delete().eq('id', sportId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.sports = state.sports.filter((s) => s.id !== sportId);
  state.teams = state.teams.filter((t) => t.sport_id !== sportId);
  state.players = state.players.filter((p) => p.sport_id !== sportId);
  state.matches = state.matches.filter((m) => m.sport_id !== sportId);
  saveLocalState(state);
}

export async function updateTeam(teamId: string, patch: Partial<Team>): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('teams').update(patch).eq('id', teamId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.teams = state.teams.map((t) => (t.id === teamId ? { ...t, ...patch } : t));
  saveLocalState(state);
}

export async function deleteTeam(teamId: string): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('teams').delete().eq('id', teamId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.teams = state.teams.filter((t) => t.id !== teamId);
  state.players = state.players.filter((p) => p.team_id !== teamId);
  state.matches = state.matches.map((m) => ({
    ...m,
    team_a_id: m.team_a_id === teamId ? null : m.team_a_id,
    team_b_id: m.team_b_id === teamId ? null : m.team_b_id,
    winner_id: m.winner_id === teamId ? null : m.winner_id,
  }));
  saveLocalState(state);
}

export async function replaceMatchesForSport(sportId: string, newMatches: Match[]): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error: delErr } = await supabase.from('matches').delete().eq('sport_id', sportId);
    if (delErr) throw delErr;
    if (newMatches.length > 0) {
      const { error: insErr } = await supabase.from('matches').insert(newMatches);
      if (insErr) throw insErr;
    }
    return;
  }

  const state = loadLocalState();
  state.matches = [...state.matches.filter((m) => m.sport_id !== sportId), ...newMatches];
  saveLocalState(state);
}

export async function updateMatch(matchId: string, patch: Partial<Match>): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('matches').update(patch).eq('id', matchId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.matches = state.matches.map((m) => (m.id === matchId ? { ...m, ...patch } : m));
  saveLocalState(state);
}

export async function updateSiteSettings(patch: Partial<SiteSettings>): Promise<void> {
  // Always mirror patch to localStorage so refresh fallbacks never resurrect deleted items
  try {
    const local = loadLocalState();
    local.settings = { ...local.settings, ...patch };
    saveLocalState(local);
  } catch {
    // ignore local quota errors
  }
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('site_settings').upsert({ id: 'main', ...patch });
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }
}

export async function bulkImportTeamsAndPlayers(params: {
  teams: Array<{
    sport_id: string;
    team_name: string;
    department: string;
    year: string;
    captain_name: string;
    captain_email: string;
    captain_phone: string;
    status: TeamStatus;
  }>;
  players: Array<{
    sport_id: string;
    team_name: string;
    name: string;
    roll_no: string;
    department: string;
    year: string;
    phone: string;
    is_captain: boolean;
    is_substitute: boolean;
  }>;
}): Promise<{ insertedTeams: number; insertedPlayers: number }> {
  let insertedTeams = 0;
  let insertedPlayers = 0;

  if (useRemoteSupabase() && supabase) {
    for (const t of params.teams) {
      const { data: existing } = await supabase
        .from('teams')
        .select('id')
        .eq('sport_id', t.sport_id)
        .ilike('team_name', t.team_name)
        .maybeSingle();

      if (!existing) {
        const { error } = await supabase.from('teams').insert(t);
        if (!error) insertedTeams++;
      }
    }

    const { data: allTeams } = await supabase.from('teams').select('id, sport_id, team_name');
    const teamLookup = new Map<string, string>();
    (allTeams || []).forEach((t: any) => {
      teamLookup.set(`${t.sport_id}::${t.team_name.toLowerCase()}`, t.id);
    });

    for (const p of params.players) {
      const teamId = teamLookup.get(`${p.sport_id}::${p.team_name.toLowerCase()}`);
      if (!teamId) continue;
      const { error } = await supabase.from('players').insert({
        team_id: teamId,
        sport_id: p.sport_id,
        name: p.name,
        roll_no: p.roll_no.toUpperCase(),
        department: p.department,
        year: p.year,
        phone: p.phone,
        is_captain: p.is_captain,
        is_substitute: p.is_substitute,
      });
      if (!error) insertedPlayers++;
    }
    return { insertedTeams, insertedPlayers };
  }

  const state = loadLocalState();
  const teamLookup = new Map<string, string>();
  state.teams.forEach((t) => teamLookup.set(`${t.sport_id}::${t.team_name.toLowerCase()}`, t.id));

  for (const t of params.teams) {
    const key = `${t.sport_id}::${t.team_name.toLowerCase()}`;
    if (!teamLookup.has(key)) {
      const id = makeId('team');
      state.teams.unshift({
        ...t,
        id,
        bonus_marks: 0,
        notes: 'Imported via Excel',
        created_at: new Date().toISOString(),
      });
      teamLookup.set(key, id);
      insertedTeams++;
    }
  }

  for (const p of params.players) {
    const teamId = teamLookup.get(`${p.sport_id}::${p.team_name.toLowerCase()}`);
    if (!teamId) continue;
    const roll = p.roll_no.trim().toUpperCase();
    const dup = state.players.some(
      (ep) => ep.sport_id === p.sport_id && ep.roll_no.toUpperCase() === roll
    );
    if (!dup) {
      state.players.push({
        id: makeId('pl'),
        team_id: teamId,
        sport_id: p.sport_id,
        name: p.name,
        roll_no: roll,
        department: p.department,
        year: p.year,
        phone: p.phone,
        is_captain: p.is_captain,
        is_substitute: p.is_substitute,
      });
      insertedPlayers++;
    }
  }

  saveLocalState(state);
  return { insertedTeams, insertedPlayers };
}

export function resetPreviewData(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_SEED_DATA));
}

export async function addAdminNote(params: {
  content: string;
  author_name: string;
  author_email: string;
}): Promise<AdminNote> {
  if (useRemoteSupabase() && supabase) {
    const { data, error } = await supabase
      .from('admin_notes')
      .insert({
        content: params.content.trim(),
        author_name: params.author_name.trim() || params.author_email,
        author_email: params.author_email.trim().toLowerCase(),
        is_pinned: false,
      })
      .select()
      .single();
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return data as AdminNote;
  }

  const state = loadLocalState();
  const note: AdminNote = {
    id: makeId('note'),
    content: params.content.trim(),
    author_name: params.author_name.trim() || params.author_email,
    author_email: params.author_email.trim().toLowerCase(),
    is_pinned: false,
    created_at: new Date().toISOString(),
  };
  state.adminNotes = [note, ...(state.adminNotes || [])];
  saveLocalState(state);
  return note;
}

export async function togglePinAdminNote(noteId: string, isPinned: boolean): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase
      .from('admin_notes')
      .update({ is_pinned: !isPinned })
      .eq('id', noteId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.adminNotes = (state.adminNotes || []).map((n) =>
    n.id === noteId ? { ...n, is_pinned: !isPinned } : n
  );
  saveLocalState(state);
}

export async function deleteAdminNote(noteId: string): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('admin_notes').delete().eq('id', noteId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.adminNotes = (state.adminNotes || []).filter((n) => n.id !== noteId);
  saveLocalState(state);
}

export async function claimAdminAccess(code: string, displayName: string): Promise<boolean> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('claim_admin_access', {
      p_code: code.trim(),
      p_name: displayName.trim(),
    });
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return Boolean(data);
  }
  return true;
}

export async function addNewsItem(params: {
  title: string;
  body: string;
  category: NewsCategory;
  image_url?: string;
  meta?: NewsItem['meta'];
  is_published: boolean;
  author_name: string;
  author_email: string;
}): Promise<NewsItem> {
  if (useRemoteSupabase() && supabase) {
    const { data, error } = await supabase
      .from('news')
      .insert({
        title: params.title.trim(),
        body: params.body.trim(),
        category: params.category,
        image_url: params.image_url || null,
        meta: params.meta || {},
        is_published: params.is_published,
        author_name: params.author_name.trim() || params.author_email,
        author_email: params.author_email.trim().toLowerCase(),
      })
      .select()
      .single();
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return data as NewsItem;
  }

  const state = loadLocalState();
  const item: NewsItem = {
    id: makeId('news'),
    title: params.title.trim(),
    body: params.body.trim(),
    category: params.category,
    image_url: params.image_url,
    meta: params.meta,
    is_published: params.is_published,
    author_name: params.author_name.trim() || params.author_email,
    author_email: params.author_email.trim().toLowerCase(),
    created_at: new Date().toISOString(),
  };
  state.news = [item, ...(state.news || [])];
  saveLocalState(state);
  return item;
}

export async function updateNewsItem(newsId: string, patch: Partial<NewsItem>): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('news').update(patch).eq('id', newsId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.news = (state.news || []).map((n) => (n.id === newsId ? { ...n, ...patch } : n));
  saveLocalState(state);
}

export async function deleteNewsItem(newsId: string): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('news').delete().eq('id', newsId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.news = (state.news || []).filter((n) => n.id !== newsId);
  saveLocalState(state);
}

export async function saveSportFormSchema(
  sportId: string,
  formSchema: FormQuestion[],
  applyToAll = false
): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    if (applyToAll) {
      const { error } = await supabase
        .from('sports')
        .update({ form_schema: formSchema })
        .neq('id', '00000000-0000-0000-0000-000000000000');
      if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    } else {
      const { error } = await supabase
        .from('sports')
        .update({ form_schema: formSchema })
        .eq('id', sportId);
      if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    }
    return;
  }

  const state = loadLocalState();
  state.sports = state.sports.map((s) =>
    applyToAll || s.id === sportId ? { ...s, form_schema: formSchema } : s
  );
  saveLocalState(state);
}

export async function submitCaptainTeamFinal(params: {
  team_id: string;
  sport_id: string;
  captain_phone?: string;
  team_name: string;
  department: string;
  year: string;
  players: Array<{
    name: string;
    roll_no: string;
    department: string;
    year: string;
    phone: string;
    is_captain: boolean;
    is_substitute: boolean;
  }>;
  form_responses: Record<string, string | string[]>;
}): Promise<void> {
  const now = new Date().toISOString();

  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.rpc('submit_captain_team_final', {
      p_team_id: params.team_id,
      p_sport_id: params.sport_id,
      p_captain_phone: params.captain_phone || '',
      p_team_name: params.team_name.trim(),
      p_department: params.department.trim(),
      p_year: params.year.trim(),
      p_players: params.players,
      p_form_responses: params.form_responses,
    });
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.teams = state.teams.map((t) =>
    t.id === params.team_id
      ? {
          ...t,
          team_name: params.team_name.trim(),
          is_submitted: true,
          submitted_at: now,
          form_responses: params.form_responses,
        }
      : t
  );
  state.players = [
    ...state.players.filter((p) => p.team_id !== params.team_id),
    ...params.players.map((p) => ({
      id: makeId('pl'),
      team_id: params.team_id,
      sport_id: params.sport_id,
      name: p.name.trim(),
      roll_no: p.roll_no.trim().toUpperCase(),
      department: (p.department || params.department).trim(),
      year: (p.year || params.year).trim(),
      phone: (p.phone || '').trim(),
      is_captain: p.is_captain,
      is_substitute: p.is_substitute,
    })),
  ];
  saveLocalState(state);
}

export async function addKnowledgeItem(params: {
  title: string;
  content: string;
  category: KnowledgeCategory;
  is_published: boolean;
  author_name: string;
  author_email: string;
}): Promise<KnowledgeItem> {
  if (useRemoteSupabase() && supabase) {
    const { data, error } = await supabase
      .from('knowledge_base')
      .insert({
        title: params.title.trim(),
        content: params.content.trim(),
        category: params.category,
        is_published: params.is_published,
        author_name: params.author_name.trim() || params.author_email,
        author_email: params.author_email.trim().toLowerCase(),
      })
      .select()
      .single();
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return data as KnowledgeItem;
  }

  const state = loadLocalState();
  const item: KnowledgeItem = {
    id: makeId('kb'),
    title: params.title.trim(),
    content: params.content.trim(),
    category: params.category,
    is_published: params.is_published,
    author_name: params.author_name.trim() || params.author_email,
    author_email: params.author_email.trim().toLowerCase(),
    created_at: new Date().toISOString(),
  };
  state.knowledgeBase = [item, ...(state.knowledgeBase || [])];
  saveLocalState(state);
  return item;
}

export async function togglePublishKnowledgeItem(id: string, isPublished: boolean): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase
      .from('knowledge_base')
      .update({ is_published: !isPublished })
      .eq('id', id);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }
  const state = loadLocalState();
  state.knowledgeBase = (state.knowledgeBase || []).map((k) =>
    k.id === id ? { ...k, is_published: !isPublished } : k
  );
  saveLocalState(state);
}

export async function deleteKnowledgeItem(id: string): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { error } = await supabase.from('knowledge_base').delete().eq('id', id);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }
  const state = loadLocalState();
  state.knowledgeBase = (state.knowledgeBase || []).filter((k) => k.id !== id);
  saveLocalState(state);
}

export async function registerTeam(params: {
  sport_id: string;
  team_name: string;
  department: string;
  year: string;
  captain_name: string;
  captain_email: string;
  captain_phone: string;
  status?: TeamStatus;
  players: Array<{
    name: string;
    roll_no: string;
    department?: string;
    year?: string;
    phone?: string;
    is_captain: boolean;
    is_substitute: boolean;
  }>;
}): Promise<string> {
  if (useRemoteSupabase() && supabase) {
    const { data, error } = await supabase.rpc('register_team_atomic', {
      p_sport_id: params.sport_id,
      p_team_name: params.team_name,
      p_department: params.department,
      p_year: params.year,
      p_captain_name: params.captain_name,
      p_captain_email: params.captain_email,
      p_captain_phone: params.captain_phone,
      p_players: params.players,
    });
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return data as string;
  }

  const state = loadLocalState();
  const teamId = makeId('team');
  state.teams.unshift({
    id: teamId,
    sport_id: params.sport_id,
    team_name: params.team_name.trim(),
    department: params.department.trim(),
    year: params.year.trim(),
    captain_name: params.captain_name.trim(),
    captain_email: params.captain_email.trim().toLowerCase(),
    captain_phone: params.captain_phone.trim(),
    status: params.status || 'pending',
    bonus_marks: 0,
    notes: '',
    created_at: new Date().toISOString(),
  });
  for (const p of params.players) {
    state.players.push({
      id: makeId('pl'),
      team_id: teamId,
      sport_id: params.sport_id,
      name: p.name.trim(),
      roll_no: p.roll_no.trim().toUpperCase(),
      department: (p.department || params.department).trim(),
      year: (p.year || params.year).trim(),
      phone: (p.phone || '').trim(),
      is_captain: p.is_captain,
      is_substitute: p.is_substitute,
    });
  }
  saveLocalState(state);
  return teamId;
}

export async function clearTeamSubmission(teamId: string): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    await supabase.from('players').delete().eq('team_id', teamId);
    const { error } = await supabase
      .from('teams')
      .update({
        is_submitted: false,
        submitted_at: null,
        form_responses: {},
      })
      .eq('id', teamId);
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return;
  }

  const state = loadLocalState();
  state.players = state.players.filter((p) => p.team_id !== teamId);
  state.teams = state.teams.map((t) =>
    t.id === teamId
      ? {
          ...t,
          is_submitted: false,
          submitted_at: null,
          form_responses: {},
        }
      : t
  );
  saveLocalState(state);
}

export async function adminSaveTeamDetails(params: {
  team: Team;
  players: Player[];
}): Promise<void> {
  if (useRemoteSupabase() && supabase) {
    const { id, created_at: _c, players: _p, ...patch } = params.team;
    const { error: tErr } = await supabase.from('teams').update(patch).eq('id', id);
    if (tErr) throw tErr;

    await supabase.from('players').delete().eq('team_id', id);
    if (params.players.length > 0) {
      const rows = params.players
        .filter((p) => p.name.trim() && p.roll_no.trim())
        .map((p) => ({
          team_id: id,
          sport_id: params.team.sport_id,
          name: p.name.trim(),
          roll_no: p.roll_no.trim().toUpperCase(),
          department: (p.department || params.team.department).trim(),
          year: (p.year || params.team.year).trim(),
          phone: (p.phone || '').trim(),
          is_captain: Boolean(p.is_captain),
          is_substitute: false,
        }));
      if (rows.length > 0) {
        const { error: pErr } = await supabase.from('players').insert(rows);
        if (pErr) throw pErr;
      }
    }
    return;
  }

  const state = loadLocalState();
  state.teams = state.teams.map((t) => (t.id === params.team.id ? { ...params.team } : t));
  state.players = [
    ...state.players.filter((p) => p.team_id !== params.team.id),
    ...params.players
      .filter((p) => p.name.trim() && p.roll_no.trim())
      .map((p) => ({
        ...p,
        id: p.id || makeId('pl'),
        team_id: params.team.id,
        sport_id: params.team.sport_id,
        name: p.name.trim(),
        roll_no: p.roll_no.trim().toUpperCase(),
        is_substitute: false,
      })),
  ];
  saveLocalState(state);
}

export async function submitDeptSportRegistration(params: {
  sport_id: string;
  department: string;
  year: string;
  team_name: string;
  captain_name: string;
  captain_email: string;
  captain_phone: string;
  players: Array<{
    name: string;
    roll_no: string;
    phone: string;
    is_captain: boolean;
  }>;
  form_responses: Record<string, string | string[]>;
}): Promise<string> {
  if (useRemoteSupabase() && supabase) {
    const { data, error } = await supabase.rpc('submit_dept_sport_registration', {
      p_sport_id: params.sport_id,
      p_department: params.department.trim(),
      p_year: params.year.trim(),
      p_team_name: params.team_name.trim(),
      p_captain_name: params.captain_name.trim(),
      p_captain_email: params.captain_email.trim().toLowerCase(),
      p_captain_phone: params.captain_phone.trim(),
      p_players: params.players,
      p_form_responses: params.form_responses,
    });
    if (error) {
      if (/schema cache|Could not find the function/i.test(error.message || '')) {
        throw new Error(
          'Database setup is incomplete: run the latest SQL migration (submit_dept_sport_registration) in Supabase SQL Editor and reload the page.'
        );
      }
      throw error;
    }
    return data as string;
  }

  const state = loadLocalState();
  const existing = state.teams.find(
    (t) =>
      t.sport_id === params.sport_id &&
      t.department.toLowerCase() === params.department.trim().toLowerCase() &&
      t.year.toLowerCase() === params.year.trim().toLowerCase()
  );
  if (existing?.is_submitted) {
    throw new Error(`A submission for ${params.department} (${params.year} Year) has already been locked.`);
  }

  const now = new Date().toISOString();
  const teamId = existing?.id || makeId('team');
  const savedTeam: Team = {
    id: teamId,
    sport_id: params.sport_id,
    team_name: params.team_name.trim() || `${params.department} (${params.year})`,
    department: params.department.trim(),
    year: params.year.trim(),
    captain_name: params.captain_name.trim() || params.captain_email,
    captain_email: params.captain_email.trim().toLowerCase(),
    captain_phone: params.captain_phone.trim(),
    status: existing?.status || 'pending',
    bonus_marks: existing?.bonus_marks || 0,
    notes: existing?.notes || '',
    is_submitted: true,
    submitted_at: now,
    form_responses: params.form_responses,
    created_at: existing?.created_at || now,
  };

  if (existing) {
    state.teams = state.teams.map((t) => (t.id === teamId ? savedTeam : t));
  } else {
    state.teams.unshift(savedTeam);
  }

  state.players = [
    ...state.players.filter((p) => p.team_id !== teamId),
    ...params.players.map((p) => ({
      id: makeId('pl'),
      team_id: teamId,
      sport_id: params.sport_id,
      name: p.name.trim(),
      roll_no: p.roll_no.trim().toUpperCase(),
      department: params.department.trim(),
      year: params.year.trim(),
      phone: p.phone.trim(),
      is_captain: p.is_captain,
      is_substitute: false,
    })),
  ];

  saveLocalState(state);
  return teamId;
}
