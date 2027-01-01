import type { AppDataState, Player, Sport, Team } from '../types';
import { loadAIConfig } from './aiSearch';

export function normalizeRoll(raw: string): string {
  return (raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function normalizePhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  // Match last 10 digits so +91 / 0 / spaces never break login
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export interface CaptainMatchResult {
  matched: boolean;
  team?: Team;
  sport?: Sport;
  captainPlayer?: Player;
  roster: Player[];
  reason: string;
  usedAI: boolean;
}

/**
 * Matches a captain strictly by Roll Number + Mobile Number,
 * completely ignoring name formatting differences (case, initials, partial name).
 * If exact normalized match fails on minor typos, optionally consults the configured
 * AI provider (Gemini/Groq) to detect likely formatting/name mismatches safely.
 */
export async function matchCaptain(
  input: { rollNo: string; phone: string; name?: string },
  data: AppDataState
): Promise<CaptainMatchResult> {
  const targetRoll = normalizeRoll(input.rollNo);
  const targetPhone = normalizePhone(input.phone);

  if (!targetRoll || targetPhone.length < 10) {
    return {
      matched: false,
      roster: [],
      reason: 'Please enter a valid roll number and 10-digit mobile number.',
      usedAI: false,
    };
  }

  // 1. Primary deterministic match: Roll No + Mobile Number (ignores name completely)
  for (const team of data.teams) {
    const teamPhone = normalizePhone(team.captain_phone);
    const teamPlayers = data.players.filter((p) => p.team_id === team.id);
    const captainRow =
      teamPlayers.find((p) => p.is_captain) ||
      teamPlayers.find((p) => normalizeRoll(p.roll_no) === targetRoll);

    const rollMatches = captainRow && normalizeRoll(captainRow.roll_no) === targetRoll;
    const phoneMatches =
      teamPhone === targetPhone ||
      (captainRow && normalizePhone(captainRow.phone) === targetPhone);

    if (rollMatches && phoneMatches) {
      const sport = data.sports.find((s) => s.id === team.sport_id);
      return {
        matched: true,
        team,
        sport,
        captainPlayer: captainRow,
        roster: teamPlayers,
        reason: 'Verified using Roll Number and Mobile Number.',
        usedAI: false,
      };
    }
  }

  // 2. Fallback: Check if a captain row has matching phone and AI can verify a minor roll typo
  const phoneCandidates = data.teams.filter(
    (t) => normalizePhone(t.captain_phone) === targetPhone
  );

  if (phoneCandidates.length > 0) {
    const config = loadAIConfig();
    const canCallAI =
      Boolean(config.apiUrl) &&
      Boolean(config.model) &&
      (config.provider === 'ollama' || Boolean(config.apiKey.trim()));

    if (canCallAI) {
      try {
        const candidates = phoneCandidates.map((t) => {
          const players = data.players.filter((p) => p.team_id === t.id);
          const cap = players.find((p) => p.is_captain) || players[0];
          return {
            team_id: t.id,
            team_name: t.team_name,
            captain_name: t.captain_name,
            roll_no: cap?.roll_no || '',
            phone: t.captain_phone,
          };
        });

        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (config.apiKey.trim()) headers.Authorization = `Bearer ${config.apiKey.trim()}`;

        const res = await fetch(config.apiUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            model: config.model,
            temperature: 0,
            messages: [
              {
                role: 'system',
                content:
                  'You verify college sports captain identity. Compare the input rollNo and optional name against candidates that ALREADY match the exact mobile number. Ignore capitalization, spaces, initials, or partial names. Only match if the rollNo is genuinely the same (or a tiny 1-character OCR/typing slip like O vs 0). Reply ONLY with JSON: {"matchedTeamId": string | null, "reason": string}.',
              },
              {
                role: 'user',
                content: JSON.stringify({
                  input: {
                    rollNo: input.rollNo,
                    name: input.name || '',
                  },
                  candidates,
                }),
              },
            ],
          }),
        });

        if (res.ok) {
          const json = await res.json();
          const raw = json?.choices?.[0]?.message?.content || '';
          const matchJson = raw.match(/\{[\s\S]*\}/);
          if (matchJson) {
            const parsed = JSON.parse(matchJson[0]) as {
              matchedTeamId?: string | null;
              reason?: string;
            };
            if (parsed.matchedTeamId) {
              const matchedTeam = phoneCandidates.find((t) => t.id === parsed.matchedTeamId);
              if (matchedTeam) {
                const roster = data.players.filter((p) => p.team_id === matchedTeam.id);
                return {
                  matched: true,
                  team: matchedTeam,
                  sport: data.sports.find((s) => s.id === matchedTeam.sport_id),
                  captainPlayer: roster.find((p) => p.is_captain) || roster[0],
                  roster,
                  reason: parsed.reason || 'Verified via AI identity matching.',
                  usedAI: true,
                };
              }
            }
          }
        }
      } catch {
        // Fall through to clean not-found response
      }
    }
  }

  return {
    matched: false,
    roster: [],
    reason: 'No matching captain found for this Roll Number and Mobile Number. Please check both details.',
    usedAI: false,
  };
}
