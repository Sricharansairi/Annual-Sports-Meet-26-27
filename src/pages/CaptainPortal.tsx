import { useState, useEffect } from 'react';
import { LogOut, CheckCircle2, Plus, Trash2, Lock } from 'lucide-react';
import { matchCaptain, type CaptainMatchResult } from '../utils/captainMatch';
import { submitCaptainTeamFinal } from '../lib/store';
import type { AppDataState, FormQuestion } from '../types';

interface CaptainPortalProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

const SESSION_KEY = 'asm_captain_session_team_id';

interface PlayerDraft {
  name: string;
  roll_no: string;
  phone: string;
  is_captain: boolean;
  is_substitute: boolean;
}

export default function CaptainPortal({ data, onRefresh }: CaptainPortalProps) {
  const [rollNo, setRollNo] = useState('');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [verified, setVerified] = useState<CaptainMatchResult | null>(null);

  const [teamNameDraft, setTeamNameDraft] = useState('');
  const [playerDrafts, setPlayerDrafts] = useState<PlayerDraft[]>([]);
  const [responses, setResponses] = useState<Record<string, string | string[]>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [currentSectionIdx, setCurrentSectionIdx] = useState(0);
  const [selectedTestSportId, setSelectedTestSportId] = useState<string>('');

  // Restore session on reload
  useEffect(() => {
    const savedTeamId = sessionStorage.getItem(SESSION_KEY);
    if (!savedTeamId || verified) return;
    const team = data.teams.find((t) => t.id === savedTeamId);
    if (!team) return;
    const roster = data.players.filter((p) => p.team_id === team.id);
    setVerified({
      matched: true,
      team,
      sport: data.sports.find((s) => s.id === team.sport_id),
      captainPlayer: roster.find((p) => p.is_captain) || roster[0],
      roster,
      reason: 'Active session restored.',
      usedAI: false,
    });
  }, [data.teams, data.players, data.sports, verified]);

  // Hydrate ALL max_players squad slots & saved form responses when captain enters or switches test sport
  useEffect(() => {
    if (!verified?.team) return;
    const team = data.teams.find((t) => t.id === verified.team!.id) || verified.team;
    const activeSportId = selectedTestSportId || team.sport_id;
    const sport =
      data.sports.find((s) => s.id === activeSportId) ||
      data.sports[0] ||
      verified.sport;
    const existingPlayers = data.players.filter((p) => p.team_id === team.id);

    setTeamNameDraft(team.team_name || `${team.department} ${sport?.name || 'Squad'}`);
    setResponses(team.form_responses || {});
    setCurrentSectionIdx(0);

    // Show ALL max_players slots immediately (first min_players are required)
    const targetSlots = sport?.max_players || sport?.min_players || 5;
    const initialDrafts: PlayerDraft[] = existingPlayers.map((p) => ({
      name: p.name,
      roll_no: p.roll_no,
      phone: p.phone || '',
      is_captain: p.is_captain,
      is_substitute: p.is_substitute,
    }));

    if (initialDrafts.length === 0) {
      initialDrafts.push({
        name: team.captain_name,
        roll_no: rollNo.trim().toUpperCase() || 'CAPTAIN',
        phone: team.captain_phone,
        is_captain: true,
        is_substitute: false,
      });
    }

    while (initialDrafts.length < targetSlots) {
      initialDrafts.push({
        name: '',
        roll_no: '',
        phone: '',
        is_captain: false,
        is_substitute: false,
      });
    }

    setPlayerDrafts(initialDrafts.slice(0, targetSlots));
  }, [verified?.team?.id, selectedTestSportId, data.sports]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setChecking(true);
    try {
      const result = await matchCaptain({ rollNo, phone, name }, data);
      if (result.matched && result.team) {
        sessionStorage.setItem(SESSION_KEY, result.team.id);
        setVerified(result);
      } else {
        // Test mode: allow entering with any credentials
        const fallbackTeam = data.teams[0];
        const fallbackSport = fallbackTeam
          ? data.sports.find((s) => s.id === fallbackTeam.sport_id)
          : data.sports[0];
        const fallbackRoster = fallbackTeam
          ? data.players.filter((p) => p.team_id === fallbackTeam.id)
          : [];
        const testTeam = fallbackTeam || {
          id: 'test-team',
          sport_id: fallbackSport?.id || '',
          team_name: 'Sample Team',
          department: 'CSE',
          year: '3rd',
          captain_name: name.trim() || 'Captain',
          captain_email: 'captain@college.edu',
          captain_phone: phone.trim() || '0000000000',
          status: 'pending' as const,
          bonus_marks: 0,
          notes: '',
          is_submitted: false,
          created_at: new Date().toISOString(),
        };
        sessionStorage.setItem(SESSION_KEY, testTeam.id);
        setVerified({
          matched: true,
          team: testTeam,
          sport: fallbackSport,
          roster: fallbackRoster,
          reason: 'Verified',
          usedAI: false,
        });
      }
    } finally {
      setChecking(false);
    }
  };

  const handleLogout = () => {
    sessionStorage.removeItem(SESSION_KEY);
    setVerified(null);
    setRollNo('');
    setPhone('');
    setName('');
    setError('');
    setSubmitError('');
  };

  const validateQuestion = (q: FormQuestion): string | null => {
    if (q.sub_fields && q.sub_fields.length > 0) {
      for (const sf of q.sub_fields) {
        const key = `${q.id}__${sf.id}`;
        const v = typeof responses[key] === 'string' ? (responses[key] as string).trim() : '';
        if (q.required && !v) {
          return `Please fill "${sf.label}" under "${q.label}".`;
        }
        if (v && sf.type === 'phone' && !/^[6-9]\d{9}$/.test(v)) {
          return `"${sf.label}" under "${q.label}" must be a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.`;
        }
      }
      return null;
    }

    const val = responses[q.id];
    const str = typeof val === 'string' ? val.trim() : '';
    const empty =
      val === undefined ||
      val === null ||
      (typeof val === 'string' && !str) ||
      (Array.isArray(val) && val.length === 0);

    if (q.required && empty) {
      return `Please answer the required question: "${q.label}"`;
    }
    if (!empty && q.type === 'phone') {
      if (!/^[6-9]\d{9}$/.test(str)) {
        return `Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9 for "${q.label}".`;
      }
    }
    if (!empty && q.type === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
        return `Please enter a valid email address for "${q.label}".`;
      }
    }
    return null;
  };

  const splitIntoSections = (items: FormQuestion[]) => {
    const sections: Array<{ title: string; description?: string; questions: FormQuestion[] }> = [];
    for (const item of items) {
      if (item.type === 'section') {
        sections.push({
          title: item.label || 'Section',
          description: item.description,
          questions: [],
        });
      } else {
        if (sections.length === 0) {
          sections.push({ title: 'Details', questions: [] });
        }
        sections[sections.length - 1].questions.push(item);
      }
    }
    return sections.filter((s) => s.questions.length > 0);
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verified?.team) return;
    setSubmitError('');

    const team = data.teams.find((t) => t.id === verified.team!.id) || verified.team;
    const activeSportId = selectedTestSportId || team.sport_id;
    const sport = data.sports.find((s) => s.id === activeSportId) || verified.sport;
    const customQuestions = (sport?.form_schema || []).filter((q) => q.type !== 'section');

    const hasCustomForm = (sport?.form_schema || []).length > 0;
    const filledPlayers = hasCustomForm
      ? []
      : playerDrafts.filter((p) => p.name.trim() && p.roll_no.trim());

    if (!hasCustomForm) {
      const minReq = sport?.min_players || 1;
      if (filledPlayers.length < minReq) {
        setSubmitError(`Please fill at least ${minReq} players (name and roll number).`);
        return;
      }

      const rolls = filledPlayers.map((p) => p.roll_no.trim().toUpperCase());
      if (new Set(rolls).size !== rolls.length) {
        setSubmitError('Duplicate roll numbers found in your squad.');
        return;
      }
    }

    // Validate all custom questions (required, India phone 6/7/8/9, email, date)
    for (const q of customQuestions) {
      const err = validateQuestion(q);
      if (err) {
        setSubmitError(err);
        return;
      }
    }

    const ok = window.confirm(
      'Once you submit, your team details are final and cannot be changed. Do you want to submit now?'
    );
    if (!ok) return;

    setSubmitting(true);
    try {
      await submitCaptainTeamFinal({
        team_id: team.id,
        sport_id: activeSportId,
        captain_phone: phone.trim() || team.captain_phone,
        team_name: teamNameDraft || team.team_name,
        department: team.department,
        year: team.year,
        players: filledPlayers.map((p) => ({
          ...p,
          department: team.department,
          year: team.year,
        })),
        form_responses: responses,
      });
      await onRefresh();
    } catch (err: any) {
      setSubmitError(err?.message || 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (verified && verified.team) {
    const team = data.teams.find((t) => t.id === verified.team!.id) || verified.team;
    const activeSportId = selectedTestSportId || team.sport_id;
    const sport =
      data.sports.find((s) => s.id === activeSportId) ||
      data.sports[0] ||
      verified.sport;
    const roster = data.players.filter((p) => p.team_id === team.id);
    const customQuestions = sport?.form_schema || [];
    const maxTotal = sport ? sport.max_players : 20;
    const minRequired = sport ? sport.min_players : 1;
    const isFinal = Boolean(team.is_submitted) && !selectedTestSportId;

    return (
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
              Captain Portal
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
              {team.team_name}
            </h1>
            <p className="mt-0.5 text-sm text-slate-600">
              {sport?.name || 'Sport'} ({sport?.gender_category || '-'}) · {team.department} · {team.year}
            </p>
          </div>
          <button onClick={handleLogout} className="btn-secondary py-1.5 px-3 text-xs">
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>

        {/* Testing Sport Selector — shows all forms created by Admin */}
        {data.sports.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-500">Available Forms:</span>
            {data.sports.map((s) => {
              const active = sport?.id === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedTestSportId(s.id);
                    setSubmitError('');
                    setCurrentSectionIdx(0);
                  }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400 hover:text-slate-900'
                  }`}
                >
                  {s.name} ({s.gender_category})
                </button>
              );
            })}
          </div>
        )}

        {/* FINAL SUBMITTED READ-ONLY VIEW */}
        {isFinal ? (
          <div className="mt-6 space-y-6">
            <div className="panel flex items-center gap-3 border-emerald-200 bg-emerald-50/50 px-5 py-4">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Team Details Submitted
                </p>
                <p className="text-xs text-slate-600">
                  Your submission is final and locked.
                  {team.submitted_at
                    ? ` Submitted on ${new Date(team.submitted_at).toLocaleString()}.`
                    : ''}
                </p>
              </div>
            </div>

            <div className="panel overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
                Final Squad ({roster.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Roll Number</th>
                      <th className="px-4 py-2.5">Role</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {roster.map((p, i) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 text-slate-500">{i + 1}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{p.name}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{p.roll_no}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">
                          {p.is_captain ? 'Captain' : 'Player'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {(() => {
              const teamMatches = data.matches
                .filter((m) => m.team_a_id === team.id || m.team_b_id === team.id)
                .sort((a, b) => a.round_number - b.round_number || a.match_number - b.match_number);
              if (teamMatches.length === 0) return null;
              return (
                <div className="panel overflow-hidden">
                  <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
                    My Matches &amp; Schedule ({teamMatches.length})
                  </div>
                  <div className="divide-y divide-slate-100">
                    {teamMatches.map((m) => {
                      const isA = m.team_a_id === team.id;
                      const oppId = isA ? m.team_b_id : m.team_a_id;
                      const oppName = m.is_bye
                        ? 'BYE (Auto Advance)'
                        : oppId
                        ? data.teams.find((t) => t.id === oppId)?.team_name || 'TBD'
                        : 'TBD';
                      const myScore = isA ? m.score_a : m.score_b;
                      const oppScore = isA ? m.score_b : m.score_a;
                      const won = m.winner_id === team.id;
                      return (
                        <div
                          key={m.id}
                          className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                        >
                          <div>
                            <p className="font-medium text-slate-900">
                              Match M{m.match_number} (Round {m.round_number}) — vs {oppName}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {m.venue || sport?.venue || 'Venue TBD'}
                              {m.scheduled_at
                                ? ` · ${new Date(m.scheduled_at).toLocaleString()}`
                                : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {m.status === 'completed' && myScore !== null && oppScore !== null && (
                              <span className="font-mono text-xs text-slate-700">
                                {myScore} – {oppScore}
                              </span>
                            )}
                            <span
                              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium capitalize ${
                                won
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : m.status === 'live'
                                  ? 'border-slate-900 bg-slate-900 text-white'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {won ? 'Won' : m.status}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {customQuestions.length > 0 && (
              <div className="space-y-4">
                {splitIntoSections(customQuestions).map((sec, sIdx) => (
                  <div key={sIdx} className="panel p-5 space-y-3">
                    <div className="border-b border-slate-100 pb-2">
                      <h2 className="text-sm font-semibold text-slate-900">{sec.title}</h2>
                      {sec.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{sec.description}</p>
                      )}
                    </div>
                    {sec.questions.map((q) => {
                      if (q.sub_fields && q.sub_fields.length > 0) {
                        const subSummary = q.sub_fields
                          .map((sf) => {
                            const v = team.form_responses?.[`${q.id}__${sf.id}`];
                            const text = Array.isArray(v) ? v.join(', ') : v || '—';
                            return `${sf.label}: ${text}`;
                          })
                          .join(' · ');
                        return (
                          <div
                            key={q.id}
                            className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0"
                          >
                            <p className="text-xs font-medium text-slate-500">{q.label}</p>
                            <p className="mt-0.5 text-sm text-slate-900">{subSummary}</p>
                          </div>
                        );
                      }
                      const ans = team.form_responses?.[q.id];
                      const display = Array.isArray(ans) ? ans.join(', ') : ans || '—';
                      return (
                        <div
                          key={q.id}
                          className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0"
                        >
                          <p className="text-xs font-medium text-slate-500">{q.label}</p>
                          <p className="mt-0.5 text-sm text-slate-900">{display}</p>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          /* EDITABLE SUBMISSION FORM (LOCKED PERMANENTLY ON SUBMIT) */
          <form onSubmit={handleFinalSubmit} noValidate className="mt-6 space-y-6">
            <div className="panel flex items-center gap-2.5 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
              <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              <span>Please review carefully. Once submitted, your team details are final.</span>
            </div>

            {/* Only show built-in Player Slots when Admin has NOT built a custom form */}
            {customQuestions.length === 0 && (
            <div className="panel p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Player Slots ({playerDrafts.length} total)
                  </h2>
                  <p className="text-xs text-slate-500">
                    First <strong className="text-slate-700">{minRequired}</strong> players are mandatory (*). Remaining{' '}
                    {Math.max(0, maxTotal - minRequired)} slots are optional.
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                {playerDrafts.map((p, idx) => {
                  const isReq = idx < minRequired;
                  return (
                  <div
                    key={idx}
                    className="grid grid-cols-1 gap-2 rounded-lg border border-slate-100 bg-slate-50/50 p-2.5 sm:grid-cols-12 sm:items-center"
                  >
                    <span className="text-xs font-medium text-slate-500 sm:col-span-2">
                      {p.is_captain ? 'Captain' : `Player ${idx + 1}`}
                      {isReq ? (
                        <span className="ml-0.5 text-red-600">*</span>
                      ) : (
                        <span className="ml-1 text-[10px] font-normal text-slate-400">opt</span>
                      )}
                    </span>
                    <input
                      value={p.name}
                      onChange={(e) =>
                        setPlayerDrafts((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, name: e.target.value } : row))
                        )
                      }
                      className="input-field sm:col-span-4"
                      placeholder="Full name"
                      required={isReq}
                    />
                    <input
                      value={p.roll_no}
                      onChange={(e) =>
                        setPlayerDrafts((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, roll_no: e.target.value } : row
                          )
                        )
                      }
                      className="input-field uppercase sm:col-span-3"
                      placeholder="Roll No"
                      required={isReq}
                    />
                    <input
                      value={p.phone}
                      inputMode="numeric"
                      maxLength={10}
                      onChange={(e) =>
                        setPlayerDrafts((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? { ...row, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }
                              : row
                          )
                        )
                      }
                      className="input-field sm:col-span-3"
                      placeholder="Phone (optional)"
                    />
                  </div>
                  );
                })}
              </div>
            </div>
            )}

            {/* Dynamic Google-Forms Questions with Multi-Step Section Breaks */}
            {customQuestions.length > 0 && (() => {
              const sections = splitIntoSections(customQuestions);
              if (sections.length === 0) return null;
              const activeSec = sections[Math.min(currentSectionIdx, sections.length - 1)];
              const isFirst = currentSectionIdx === 0;
              const isLast = currentSectionIdx >= sections.length - 1;
              return (
                <div className="panel p-5 space-y-5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">{activeSec.title}</h2>
                      {activeSec.description && (
                        <p className="mt-0.5 text-xs text-slate-500">{activeSec.description}</p>
                      )}
                    </div>
                    {sections.length > 1 && (
                      <span className="rounded-full border border-slate-200 px-2.5 py-0.5 text-[11px] text-slate-600">
                        Section {currentSectionIdx + 1} of {sections.length}
                      </span>
                    )}
                  </div>

                  {activeSec.questions.map((q) =>
                    q.sub_fields && q.sub_fields.length > 0 ? (
                      <div key={q.id} className="space-y-1.5">
                        <label className="block text-sm font-medium text-slate-900">
                          {q.label}
                          {q.required && <span className="ml-1 text-red-600">*</span>}
                        </label>
                        {q.description && (
                          <p className="text-xs text-slate-500">{q.description}</p>
                        )}
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          {q.sub_fields.map((sf) => {
                            const key = `${q.id}__${sf.id}`;
                            const v = typeof responses[key] === 'string' ? (responses[key] as string) : '';
                            if (sf.type === 'dropdown') {
                              return (
                                <select
                                  key={sf.id}
                                  value={v}
                                  onChange={(e) =>
                                    setResponses((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  className="input-field text-xs"
                                  required={q.required}
                                >
                                  <option value="">{sf.label}</option>
                                  {(sf.options || []).filter(Boolean).map((opt) => (
                                    <option key={opt} value={opt}>
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              );
                            }
                            if (sf.type === 'long_text') {
                              return (
                                <textarea
                                  key={sf.id}
                                  rows={2}
                                  value={v}
                                  onChange={(e) =>
                                    setResponses((prev) => ({ ...prev, [key]: e.target.value }))
                                  }
                                  placeholder={sf.label}
                                  className="input-field resize-none text-xs"
                                  required={q.required}
                                />
                              );
                            }
                            return (
                              <input
                                key={sf.id}
                                type={sf.type === 'number' ? 'number' : sf.type === 'date' ? 'date' : sf.type === 'email' ? 'email' : sf.type === 'phone' ? 'tel' : 'text'}
                                inputMode={sf.type === 'phone' ? 'numeric' : undefined}
                                maxLength={sf.type === 'phone' ? 10 : undefined}
                                value={v}
                                onChange={(e) => {
                                  const next =
                                    sf.type === 'phone'
                                      ? e.target.value.replace(/\D/g, '').slice(0, 10)
                                      : e.target.value;
                                  setResponses((prev) => ({ ...prev, [key]: next }));
                                }}
                                placeholder={sf.label}
                                className="input-field text-xs"
                                required={q.required}
                              />
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                    <DynamicQuestionField
                      key={q.id}
                      question={q}
                      value={responses[q.id]}
                      onChange={(val) =>
                        setResponses((prev) => ({ ...prev, [q.id]: val }))
                      }
                    />
                    )
                  )}

                  {sections.length > 1 && (
                    <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => {
                          setSubmitError('');
                          setCurrentSectionIdx((i) => Math.max(0, i - 1));
                        }}
                        className="btn-secondary py-1.5 px-3 text-xs"
                      >
                        Back
                      </button>
                      {!isLast && (
                        <button
                          type="button"
                          onClick={() => {
                            setSubmitError('');
                            for (const q of activeSec.questions) {
                              const err = validateQuestion(q);
                              if (err) {
                                setSubmitError(err);
                                return;
                              }
                            }
                            setCurrentSectionIdx((i) => Math.min(sections.length - 1, i + 1));
                          }}
                          className="btn-primary py-1.5 px-4 text-xs"
                        >
                          Next Section
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {submitError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                {submitError}
              </div>
            )}

            <div className="flex justify-end">
              <button type="submit" disabled={submitting} className="btn-primary px-6 py-2.5">
                {submitting ? 'Submitting...' : 'Submit Final Details'}
              </button>
            </div>
          </form>
        )}
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-[65vh] max-w-md items-center px-4 py-12">
      <div className="panel w-full p-8">
        <div className="text-center">
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">Captain Login</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Enter your Roll Number and Mobile Number to continue.
          </p>
        </div>

        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Roll Number</label>
            <input
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value)}
              className="input-field uppercase"
              placeholder="e.g. 23CSE001"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">Mobile Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="input-field"
              placeholder="10-digit mobile number"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Name <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="input-field"
              placeholder="Full or partial name"
            />
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <button type="submit" disabled={checking} className="btn-primary w-full py-2.5">
            {checking ? 'Verifying...' : 'Continue'}
          </button>
        </form>
      </div>
    </main>
  );
}

function DynamicQuestionField({
  question,
  value,
  onChange,
}: {
  question: FormQuestion;
  value: string | string[] | undefined;
  onChange: (v: string | string[]) => void;
}) {
  const strVal = typeof value === 'string' ? value : '';
  const arrVal = Array.isArray(value) ? value : [];

  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium text-slate-900">
        {question.label}
        {question.required && <span className="ml-1 text-red-600">*</span>}
      </label>
      {question.description && (
        <p className="text-xs text-slate-500">{question.description}</p>
      )}

      {question.type === 'short_text' && (
        <input
          value={strVal}
          onChange={(e) => onChange(e.target.value)}
          className="input-field"
          required={question.required}
        />
      )}
      {question.type === 'long_text' && (
        <textarea
          rows={3}
          value={strVal}
          onChange={(e) => onChange(e.target.value)}
          className="input-field resize-none"
          required={question.required}
        />
      )}
      {question.type === 'number' && (
        <input
          type="number"
          value={strVal}
          onChange={(e) => onChange(e.target.value)}
          className="input-field max-w-xs"
          required={question.required}
        />
      )}
      {question.type === 'email' && (
        <input
          type="email"
          value={strVal}
          onChange={(e) => onChange(e.target.value)}
          className="input-field max-w-md"
          required={question.required}
        />
      )}
      {question.type === 'phone' && (
        <div className="space-y-1">
          <input
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={strVal}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 10);
              onChange(digits);
            }}
            placeholder="10-digit mobile number"
            className="input-field max-w-xs"
            required={question.required}
          />
          {strVal.length > 0 && !/^[6-9]\d{9}$/.test(strVal) && (
            <p className="text-[11px] text-red-600">
              Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.
            </p>
          )}
        </div>
      )}
      {question.type === 'date' && (
        <input
          type="date"
          value={strVal}
          onChange={(e) => onChange(e.target.value)}
          className="input-field max-w-xs"
          required={question.required}
        />
      )}
      {question.type === 'dropdown' && (
        <select
          value={strVal}
          onChange={(e) => onChange(e.target.value)}
          className="input-field max-w-md"
          required={question.required}
        >
          <option value="">Select an option</option>
          {(question.options || []).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      )}
      {question.type === 'multiple_choice' && (
        <div className="space-y-1.5 pt-1">
          {(question.options || []).map((opt) => (
            <label key={opt} className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="radio"
                name={question.id}
                checked={strVal === opt}
                onChange={() => onChange(opt)}
                required={question.required}
              />
              {opt}
            </label>
          ))}
        </div>
      )}
      {question.type === 'checkboxes' && (
        <div className="space-y-1.5 pt-1">
          {(question.options || []).map((opt) => {
            const checked = arrVal.includes(opt);
            return (
              <label key={opt} className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    onChange(
                      checked ? arrVal.filter((x) => x !== opt) : [...arrVal, opt]
                    );
                  }}
                />
                {opt}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
