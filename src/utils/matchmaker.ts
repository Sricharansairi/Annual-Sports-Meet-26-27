import type { Match, Sport, Standing, Team } from '../types';
import { makeId } from '../lib/store';

/** Seeded PRNG (Mulberry32) so admins can optionally reproduce a draw. */
function createRng(seed?: string): () => number {
  if (!seed || !seed.trim()) return Math.random;
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Fisher–Yates shuffle */
export function shuffleTeams(teams: Team[], seed?: string, avoidSameDept = false): Team[] {
  const rng = createRng(seed);
  const arr = [...teams];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }

  if (avoidSameDept && arr.length > 2) {
    // Simple pass to break adjacent same-department pairs where possible
    for (let i = 0; i < arr.length - 1; i += 2) {
      if (arr[i].department === arr[i + 1].department) {
        const swapIdx = arr.findIndex(
          (candidate, idx) => idx > i + 1 && candidate.department !== arr[i].department
        );
        if (swapIdx !== -1) {
          [arr[i + 1], arr[swapIdx]] = [arr[swapIdx], arr[i + 1]];
        }
      }
    }
  }

  return arr;
}

/** Generate Knockout bracket with automatic BYEs and next-round linkage. */
export function generateKnockoutMatches(
  sport: Sport,
  teams: Team[],
  options: { seed?: string; avoidSameDept?: boolean } = {}
): Match[] {
  if (teams.length < 2) return [];
  const shuffled = shuffleTeams(teams, options.seed, options.avoidSameDept);

  let bracketSize = 1;
  while (bracketSize < shuffled.length) bracketSize *= 2;
  const totalRounds = Math.log2(bracketSize);

  const rounds: Match[][] = [];
  let matchCounter = 1;

  // Create empty matches from final round down or round 1 up
  for (let r = 1; r <= totalRounds; r++) {
    const count = bracketSize / Math.pow(2, r);
    const roundMatches: Match[] = [];
    for (let m = 0; m < count; m++) {
      roundMatches.push({
        id: makeId('match'),
        sport_id: sport.id,
        round_number: r,
        match_number: matchCounter++,
        group_name: null,
        team_a_id: null,
        team_b_id: null,
        is_bye: false,
        scheduled_at: null,
        venue: sport.venue || '',
        status: 'scheduled',
        score_a: null,
        score_b: null,
        score_details: {},
        winner_id: null,
        next_match_id: null,
        next_match_slot: null,
        is_locked: false,
      });
    }
    rounds.push(roundMatches);
  }

  // Link each match to its next round match
  for (let r = 0; r < totalRounds - 1; r++) {
    for (let m = 0; m < rounds[r].length; m++) {
      const nextIdx = Math.floor(m / 2);
      rounds[r][m].next_match_id = rounds[r + 1][nextIdx].id;
      rounds[r][m].next_match_slot = m % 2 === 0 ? 'A' : 'B';
    }
  }

  // Place teams & spread BYEs evenly across top and bottom halves (real tournament seeding)
  const round1 = rounds[0];
  const byeCount = bracketSize - shuffled.length;
  const byeIndices = new Set<number>();
  if (byeCount > 0) {
    // Alternate between top-most and bottom-most slots so halves stay balanced
    let lo = 0;
    let hi = round1.length - 1;
    let takeTop = true;
    while (byeIndices.size < byeCount && lo <= hi) {
      if (takeTop) {
        byeIndices.add(lo++);
      } else {
        byeIndices.add(hi--);
      }
      takeTop = !takeTop;
    }
  }

  let teamIdx = 0;
  for (let i = 0; i < round1.length; i++) {
    const match = round1[i];
    if (byeIndices.has(i)) {
      match.team_a_id = shuffled[teamIdx++]?.id || null;
      match.team_b_id = null;
      match.is_bye = true;
      match.status = 'completed';
      match.winner_id = match.team_a_id;
    } else {
      match.team_a_id = shuffled[teamIdx++]?.id || null;
      match.team_b_id = shuffled[teamIdx++]?.id || null;
    }

    // Auto-advance BYE winners into Round 2
    if (match.is_bye && match.winner_id && match.next_match_id) {
      const nextMatch = rounds[1]?.find((nm) => nm.id === match.next_match_id);
      if (nextMatch) {
        if (match.next_match_slot === 'A') nextMatch.team_a_id = match.winner_id;
        else nextMatch.team_b_id = match.winner_id;
      }
    }
  }

  return rounds.flat();
}

/** Generate Round-Robin League matches (every team plays every other team once). */
export function generateLeagueMatches(
  sport: Sport,
  teams: Team[],
  options: { seed?: string; groupName?: string | null } = {}
): Match[] {
  if (teams.length < 2) return [];
  const shuffled = shuffleTeams(teams, options.seed);
  const matches: Match[] = [];
  let matchNumber = 1;

  for (let i = 0; i < shuffled.length; i++) {
    for (let j = i + 1; j < shuffled.length; j++) {
      matches.push({
        id: makeId('match'),
        sport_id: sport.id,
        round_number: 1,
        match_number: matchNumber++,
        group_name: options.groupName || null,
        team_a_id: shuffled[i].id,
        team_b_id: shuffled[j].id,
        is_bye: false,
        scheduled_at: null,
        venue: sport.venue || '',
        status: 'scheduled',
        score_a: null,
        score_b: null,
        score_details: {},
        winner_id: null,
        next_match_id: null,
        next_match_slot: null,
        is_locked: false,
      });
    }
  }
  return matches;
}

/** Generate Groups + League matches (splits teams into Group A / Group B / ...). */
export function generateGroupsMatches(
  sport: Sport,
  teams: Team[],
  options: { seed?: string; avoidSameDept?: boolean } = {}
): Match[] {
  if (teams.length < 4) return generateLeagueMatches(sport, teams, options);
  const shuffled = shuffleTeams(teams, options.seed, options.avoidSameDept);
  const groupCount = teams.length >= 12 ? 4 : 2;
  const labels = ['Group A', 'Group B', 'Group C', 'Group D'];
  const groups: Team[][] = Array.from({ length: groupCount }, () => []);

  shuffled.forEach((t, idx) => {
    groups[idx % groupCount].push(t);
  });

  let all: Match[] = [];
  let counter = 1;
  groups.forEach((grp, idx) => {
    const grpMatches = generateLeagueMatches(sport, grp, {
      groupName: labels[idx],
    }).map((m) => ({ ...m, match_number: counter++ }));
    all = [...all, ...grpMatches];
  });

  return all;
}

export function generateFixtures(
  sport: Sport,
  teams: Team[],
  options: { seed?: string; avoidSameDept?: boolean } = {}
): Match[] {
  if (sport.format === 'league') return generateLeagueMatches(sport, teams, options);
  if (sport.format === 'groups_knockout') return generateGroupsMatches(sport, teams, options);
  return generateKnockoutMatches(sport, teams, options);
}

export function getRoundLabel(roundNumber: number, totalRounds: number, format: string): string {
  if (format === 'league') return 'League Stage';
  if (format === 'groups_knockout') return 'Group Stage';
  const remaining = totalRounds - roundNumber;
  if (remaining === 0) return 'Final';
  if (remaining === 1) return 'Semi-Finals';
  if (remaining === 2) return 'Quarter-Finals';
  return `Round ${roundNumber}`;
}

export function computeStandings(
  sports: Sport[],
  teams: Team[],
  matches: Match[],
  sportIdFilter = 'all'
): Standing[] {
  const sportMap = new Map(sports.map((s) => [s.id, s]));
  const eligibleTeams = teams.filter(
    (t) =>
      t.status !== 'rejected' &&
      (sportIdFilter === 'all' || t.sport_id === sportIdFilter)
  );

  const map = new Map<string, Standing>();
  for (const t of eligibleTeams) {
    const sport = sportMap.get(t.sport_id);
    if (!sport) continue;
    map.set(t.id, {
      rank: 0,
      team_id: t.id,
      team_name: t.team_name,
      department: t.department,
      year: t.year,
      sport_id: t.sport_id,
      sport_name: sport.name,
      played: 0,
      won: 0,
      drawn: 0,
      lost: 0,
      scored: 0,
      conceded: 0,
      diff: 0,
      bonus_marks: Number(t.bonus_marks || 0),
      points: Number(t.bonus_marks || 0),
    });
  }

  for (const m of matches) {
    if (m.is_bye || m.status !== 'completed') continue;
    const sport = sportMap.get(m.sport_id);
    if (!sport) continue;
    const a = m.team_a_id ? map.get(m.team_a_id) : undefined;
    const b = m.team_b_id ? map.get(m.team_b_id) : undefined;

    const sa = Number(m.score_a ?? 0);
    const sb = Number(m.score_b ?? 0);

    if (a && b) {
      a.played += 1;
      b.played += 1;
      a.scored += sa;
      a.conceded += sb;
      b.scored += sb;
      b.conceded += sa;

      if (m.winner_id === a.team_id) {
        a.won += 1;
        a.points += sport.points_win;
        b.lost += 1;
        b.points += sport.points_loss;
      } else if (m.winner_id === b.team_id) {
        b.won += 1;
        b.points += sport.points_win;
        a.lost += 1;
        a.points += sport.points_loss;
      } else if (sa === sb) {
        a.drawn += 1;
        b.drawn += 1;
        a.points += sport.points_draw;
        b.points += sport.points_draw;
      }
    }
  }

  const list = Array.from(map.values()).map((s) => ({
    ...s,
    diff: s.scored - s.conceded,
  }));

  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    if (b.diff !== a.diff) return b.diff - a.diff;
    return a.team_name.localeCompare(b.team_name);
  });

  return list.map((s, idx) => ({ ...s, rank: idx + 1 }));
}
