import { loadAIConfig } from './aiSearch';
import { makeId } from '../lib/store';
import type { Match, Sport, Team } from '../types';

export interface AIMatchResult {
  matches: Match[];
  note: string;
  usedAI: boolean;
}

/**
 * Resolves Gemini endpoint first (since user specifically requested Gemini for
 * incremental bracket editing & mapping winners into next-round matches).
 */
function resolveGeminiOrConfiguredEndpoint() {
  const geminiKey = (import.meta.env.VITE_GEMINI_API_KEY || '').trim();
  if (geminiKey) {
    return {
      apiUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
      model: 'gemini-3.5-flash-lite',
      apiKey: geminiKey,
      provider: 'gemini',
    };
  }
  const fallback = loadAIConfig();
  return {
    apiUrl: fallback.apiUrl,
    model: fallback.model,
    apiKey: fallback.apiKey,
    provider: fallback.provider,
  };
}

/**
 * Incrementally edits or creates tournament matches using Google Gemini.
 * Understands commands like:
 * - "now ece won and it won so match between them"
 * - "mark aiml as winner and pair with eee in round 2"
 * - "pair all 6 teams into 3 matches"
 * Returns updated matches WITH next_match_id SVG connector links intact!
 */
export async function generateMatchesWithAI(
  sport: Sport,
  teams: Team[],
  currentMatches: Match[],
  instruction: string
): Promise<AIMatchResult> {
  const cfg = resolveGeminiOrConfiguredEndpoint();
  const canCall =
    Boolean(cfg.apiUrl) &&
    Boolean(cfg.model) &&
    (cfg.provider === 'ollama' || Boolean(cfg.apiKey.trim()));

  if (!canCall) {
    return {
      matches: currentMatches.length > 0 ? currentMatches : buildEvenPairs(sport, teams),
      note: 'Gemini API key not configured — showing current bracket.',
      usedAI: false,
    };
  }

  const teamSummary = teams.map((t) => ({
    id: t.id,
    name: t.team_name,
    dept: t.department,
  }));

  const matchSummary = currentMatches.map((m) => ({
    key: m.id,
    round: m.round_number,
    match_number: m.match_number,
    team_a_id: m.team_a_id,
    team_b_id: m.team_b_id,
    is_bye: m.is_bye,
    winner_id: m.winner_id,
    next_key: m.next_match_id,
    next_slot: m.next_match_slot,
  }));

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (cfg.apiKey.trim()) headers.Authorization = `Bearer ${cfg.apiKey.trim()}`;

    const res = await fetch(cfg.apiUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              'You are a smart tournament bracket editor. Given `teams`, `currentMatches`, and an admin `instruction`, output the COMPLETE updated bracket as valid JSON ONLY (no markdown fences, no prose outside JSON) with shape:\n{"note": "brief 1-sentence summary", "matches": [{"key": "existing id or new-1", "round": 1, "team_a_id": "team_id or null", "team_b_id": "team_id or null", "is_bye": false, "winner_id": "team_id or null", "next_key": "target match key or null", "next_slot": "A or B or null"}]}\nRules:\n1. KEEP all existing matches from `currentMatches` unless the admin explicitly asks to reset/regenerate from scratch.\n2. If the admin says a team won (e.g. "ece won and it won so match between them"), set `winner_id` on their existing Round 1 matches, ADD a NEW match in `round: maxRound + 1` (e.g. `key: "new-1"`) pairing those winners, AND set `next_key: "new-1"` with `next_slot: "A"` / `"B"` on their Round 1 matches so the bracket lines connect!\n3. Use ONLY exact team IDs from `teams`. Never invent IDs.',
          },
          {
            role: 'user',
            content: JSON.stringify({
              sport: sport.name,
              instruction: instruction.trim(),
              teams: teamSummary,
              currentMatches: matchSummary,
            }),
          },
        ],
      }),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const raw = (json?.choices?.[0]?.message?.content || '').trim();
    const matchJson = raw.match(/\{[\s\S]*\}/);
    if (!matchJson) throw new Error('Invalid AI JSON format');

    const parsed = JSON.parse(matchJson[0]) as {
      note?: string;
      matches?: Array<{
        key?: string;
        round?: number;
        team_a_id?: string | null;
        team_b_id?: string | null;
        is_bye?: boolean;
        winner_id?: string | null;
        next_key?: string | null;
        next_slot?: 'A' | 'B' | null;
      }>;
    };

    const validTeamIds = new Set(teams.map((t) => t.id));
    const existingById = new Map(currentMatches.map((m) => [m.id, m]));
    const rawList = parsed.matches || [];
    if (rawList.length === 0) throw new Error('No matches returned');

    // First pass: map AI keys -> real Match IDs
    const keyToRealId = new Map<string, string>();
    rawList.forEach((m, idx) => {
      const k = m.key || `row-${idx}`;
      if (existingById.has(k)) keyToRealId.set(k, k);
      else keyToRealId.set(k, makeId('match'));
    });

    // Second pass: construct full Match[] with linked next_match_id connectors
    const updated: Match[] = rawList.map((m, idx) => {
      const k = m.key || `row-${idx}`;
      const realId = keyToRealId.get(k)!;
      const prev = existingById.get(realId);

      const isBye = Boolean(m.is_bye || (m.team_a_id && !m.team_b_id && !prev));
      const aId = m.team_a_id && validTeamIds.has(m.team_a_id) ? m.team_a_id : null;
      const bId = !isBye && m.team_b_id && validTeamIds.has(m.team_b_id) ? m.team_b_id : null;
      const winId =
        m.winner_id && validTeamIds.has(m.winner_id)
          ? m.winner_id
          : isBye
          ? aId
          : prev?.winner_id || null;

      const nextId = m.next_key ? keyToRealId.get(m.next_key) || null : null;

      return {
        id: realId,
        sport_id: sport.id,
        round_number: Math.max(1, Number(m.round) || prev?.round_number || 1),
        match_number: idx + 1,
        group_name: prev?.group_name || null,
        team_a_id: aId,
        team_b_id: bId,
        is_bye: isBye,
        scheduled_at: prev?.scheduled_at || null,
        venue: prev?.venue || sport.venue || '',
        status: winId ? 'completed' : prev?.status || 'scheduled',
        score_a: prev?.score_a ?? null,
        score_b: prev?.score_b ?? null,
        score_details: prev?.score_details || {},
        winner_id: winId,
        next_match_id: nextId,
        next_match_slot: m.next_slot === 'A' || m.next_slot === 'B' ? m.next_slot : null,
        is_locked: false,
      };
    });

    return {
      matches: updated,
      note: parsed.note || `Updated bracket (${updated.length} matches).`,
      usedAI: true,
    };
  } catch (err: any) {
    return {
      matches: currentMatches.length > 0 ? currentMatches : buildEvenPairs(sport, teams),
      note: `Could not update bracket (${err?.message || 'AI error'}).`,
      usedAI: false,
    };
  }
}

/** Pairs all active teams directly into Round 1 matches (e.g. 6 teams -> 3 matches). */
export function buildEvenPairs(sport: Sport, teams: Team[]): Match[] {
  const arr = [...teams];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  const matches: Match[] = [];
  let num = 1;
  for (let i = 0; i < arr.length; i += 2) {
    const a = arr[i];
    const b = arr[i + 1] || null;
    matches.push({
      id: makeId('match'),
      sport_id: sport.id,
      round_number: 1,
      match_number: num++,
      group_name: null,
      team_a_id: a.id,
      team_b_id: b ? b.id : null,
      is_bye: !b,
      scheduled_at: null,
      venue: sport.venue || '',
      status: b ? 'scheduled' : 'completed',
      score_a: null,
      score_b: null,
      score_details: {},
      winner_id: b ? null : a.id,
      next_match_id: null,
      next_match_slot: null,
      is_locked: false,
    });
  }
  return matches;
}
