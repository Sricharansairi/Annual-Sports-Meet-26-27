import type { FormQuestion, FormQuestionType } from '../types';

export interface SuggestedQuestion {
  label: string;
  type: FormQuestionType;
  required: boolean;
  reason: string;
  options?: string[];
}

/**
 * Smart pattern-aware suggestion engine (zero-latency, works everywhere).
 * Detects sequences like "Player 1" -> "Player 2" -> "Player 3",
 * paired fields ("Name" -> "Roll No" / "Phone"), and missing sport essentials.
 */
export function getNextQuestionSuggestions(
  existing: FormQuestion[],
  maxPlayers = 0
): SuggestedQuestion[] {
  const suggestions: SuggestedQuestion[] = [];
  const lowerLabels = new Set(existing.map((q) => q.label.trim().toLowerCase()));

  // 1. Sequence detection on the latest question (e.g., "Player 2" -> "Player 3")
  for (let i = existing.length - 1; i >= 0; i--) {
    const label = existing[i].label.trim();
    const numMatch = label.match(/^(.*?)(\d+)(\s*.*)$/);
    if (numMatch) {
      const prefix = numMatch[1];
      const num = parseInt(numMatch[2], 10);
      const suffix = numMatch[3] || '';
      const nextNum = num + 1;
      const nextLabel = `${prefix}${nextNum}${suffix}`.trim();

      const withinLimit = maxPlayers <= 0 || !/player/i.test(prefix) || nextNum <= maxPlayers;
      if (withinLimit && !lowerLabels.has(nextLabel.toLowerCase())) {
        suggestions.push({
          label: nextLabel,
          type: existing[i].type,
          required: existing[i].required,
          reason: `Next after "${label}"`,
        });
      }

      // If user added "Player 2" or "Player 2 Name", also suggest paired Roll No
      if (/player/i.test(prefix) && !/roll/i.test(suffix)) {
        const rollLabel = `${prefix}${num} Roll No`.trim();
        if (!lowerLabels.has(rollLabel.toLowerCase())) {
          suggestions.push({
            label: rollLabel,
            type: 'short_text',
            required: true,
            reason: `Pair with ${prefix.trim()} ${num}`,
          });
        }
      }
      break;
    }
  }

  // 2. Smart contextual essentials if not yet added
  const essentials: SuggestedQuestion[] = [
    { label: 'Player 1 Name', type: 'short_text', required: true, reason: 'Start player sequence' },
    { label: 'Player 1 Roll No', type: 'short_text', required: true, reason: 'Unique ID check' },
    { label: 'Team Name', type: 'short_text', required: true, reason: 'Team identifier' },
    {
      label: 'Department',
      type: 'dropdown',
      required: true,
      options: ['CSE', 'ECE', 'EEE', 'MECH', 'CIVIL', 'IT', 'AIML', 'DS', 'MBA'],
      reason: 'Department filter',
    },
    {
      label: 'Year',
      type: 'dropdown',
      required: true,
      options: ['1st', '2nd', '3rd', '4th'],
      reason: 'Year filter',
    },
    { label: 'Captain Contact Number', type: 'phone', required: true, reason: 'Match updates' },
    {
      label: 'Jersey Size',
      type: 'dropdown',
      required: false,
      options: ['S', 'M', 'L', 'XL', 'XXL'],
      reason: 'Kit sizing',
    },
  ];

  for (const item of essentials) {
    if (suggestions.length >= 4) break;
    if (!lowerLabels.has(item.label.toLowerCase())) {
      // Skip "Player 1 Name" if any numbered player already exists
      if (item.label === 'Player 1 Name' && existing.some((q) => /player\s*\d+/i.test(q.label))) {
        continue;
      }
      if (item.label === 'Player 1 Roll No' && existing.some((q) => /player\s*\d+.*roll/i.test(q.label))) {
        continue;
      }
      suggestions.push(item);
    }
  }

  return suggestions.slice(0, 4);
}

/**
 * Generates remaining sequential player questions up to maxPlayers.
 * Example: if Player 1 and Player 2 exist and maxPlayers is 6, creates Player 3..Player 6.
 */
export function detectHighestPlayerNumber(existing: FormQuestion[]): number {
  let highest = 0;
  for (const q of existing) {
    const m = q.label.match(/player\s*(\d+)/i);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > highest) highest = n;
    }
  }
  return highest;
}

export interface AdminActionSuggestion {
  id: string;
  label: string;
  tab: 'sports' | 'news' | 'teams' | 'fixtures' | 'scores' | 'notes' | 'settings';
}

/**
 * Global context-aware suggestions shown ONLY across Admin pages.
 */
export function getAdminActionSuggestions(data: import('../types').AppDataState): AdminActionSuggestion[] {
  const list: AdminActionSuggestion[] = [];

  if (data.sports.length === 0) {
    list.push({ id: 'add-sport', label: 'Create your first sport', tab: 'sports' });
  } else {
    const draftSport = data.sports.find((s) => !s.is_published);
    if (draftSport) {
      list.push({ id: `pub-${draftSport.id}`, label: `Publish "${draftSport.name}"`, tab: 'sports' });
    }
    const noQuestionsSport = data.sports.find((s) => !s.form_schema || s.form_schema.length === 0);
    if (noQuestionsSport) {
      list.push({ id: `qs-${noQuestionsSport.id}`, label: `Add questions for "${noQuestionsSport.name}"`, tab: 'sports' });
    }
  }

  const pendingTeams = data.teams.filter((t) => t.status === 'pending').length;
  if (pendingTeams > 0) {
    list.push({
      id: 'pending-teams',
      label: `Review ${pendingTeams} pending team${pendingTeams === 1 ? '' : 's'}`,
      tab: 'teams',
    });
  }

  for (const s of data.sports) {
    const approved = data.teams.filter((t) => t.sport_id === s.id && t.status === 'approved').length;
    const hasMatches = data.matches.some((m) => m.sport_id === s.id);
    if (approved >= 2 && !hasMatches) {
      list.push({
        id: `draw-${s.id}`,
        label: `Generate draw for "${s.name}" (${approved} teams)`,
        tab: 'fixtures',
      });
      break;
    }
  }

  const openMatches = data.matches.filter((m) => !m.is_bye && m.status !== 'completed').length;
  if (openMatches > 0) {
    list.push({
      id: 'enter-scores',
      label: `Enter scores for ${openMatches} match${openMatches === 1 ? '' : 'es'}`,
      tab: 'scores',
    });
  }

  if ((data.news || []).length === 0) {
    list.push({ id: 'add-news', label: 'Post an opening announcement', tab: 'news' });
  }

  if ((data.knowledgeBase || []).length <= 1) {
    list.push({ id: 'add-rag', label: 'Add Sri Indu sports history to AI RAG', tab: 'notes' });
  }

  return list.slice(0, 4);
}
