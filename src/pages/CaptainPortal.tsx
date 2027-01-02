import { useState, useEffect, useMemo } from 'react';
import {
  LogOut,
  CheckCircle2,
  Lock,
  ArrowLeft,
  Building2,
  Check,
  FileText,
} from 'lucide-react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { submitDeptSportRegistration } from '../lib/store';
import { DEPARTMENTS } from '../lib/seedData';
import { SportIconBadge, YearIcon } from '../components/SportIcon';
import { useDialog } from '../components/AppDialog';
import type { AppDataState, FormQuestion, Sport } from '../types';

interface CaptainPortalProps {
  data: AppDataState;
  onRefresh: () => Promise<void>;
}

interface PlayerDraft {
  name: string;
  roll_no: string;
  phone: string;
  is_captain: boolean;
}

const DEFAULT_YEARS = ['1st', '2nd', '3rd', '4th'];

export default function CaptainPortal({ data, onRefresh }: CaptainPortalProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginErr, setLoginErr] = useState('');

  const [selectedDept, setSelectedDept] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string | null>(null);
  const [selectedSport, setSelectedSport] = useState<Sport | null>(null);

  const [playerDrafts, setPlayerDrafts] = useState<PlayerDraft[]>([]);
  const [responses, setResponses] = useState<Record<string, string | string[]>>({});
  const [currentSectionIdx, setCurrentSectionIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const { confirm } = useDialog();

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setAuthLoading(false);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => subscription.unsubscribe();
  }, []);

  const userEmail = session?.user?.email?.toLowerCase() || '';
  const userName =
    session?.user?.user_metadata?.full_name || userEmail.split('@')[0] || 'Player';

  const years = useMemo(
    () =>
      data.settings.custom_years && data.settings.custom_years.length > 0
        ? data.settings.custom_years
        : DEFAULT_YEARS,
    [data.settings.custom_years]
  );

  const departments = useMemo(
    () =>
      data.settings.custom_departments && data.settings.custom_departments.length > 0
        ? data.settings.custom_departments
        : DEPARTMENTS,
    [data.settings.custom_departments]
  );

  const publishedSports = useMemo(
    () => data.sports.filter((s) => s.is_published),
    [data.sports]
  );

  // Hydrate empty player slots when selecting an unsubmitted sport without custom Google Form
  useEffect(() => {
    if (!selectedSport) return;
    setResponses({});
    setCurrentSectionIdx(0);
    setSubmitError('');
    const targetSlots = selectedSport.max_players || selectedSport.min_players || 6;
    const rows: PlayerDraft[] = [];
    for (let i = 0; i < targetSlots; i++) {
      rows.push({
        name: i === 0 ? userName : '',
        roll_no: '',
        phone: '',
        is_captain: i === 0,
      });
    }
    setPlayerDrafts(rows);
  }, [selectedSport?.id, userName]);

  const handleGoogleSignIn = async () => {
    if (!supabase) {
      setLoginErr('Authentication service is not configured.');
      return;
    }
    setLoginErr('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/login` },
    });
    if (error) setLoginErr(error.message);
  };

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setSelectedDept(null);
    setSelectedYear(null);
    setSelectedSport(null);
  };

  const findExistingTeam = (sportId: string, dept: string, year: string) =>
    data.teams.find(
      (t) =>
        t.sport_id === sportId &&
        t.department.toLowerCase() === dept.toLowerCase() &&
        t.year.toLowerCase() === year.toLowerCase()
    );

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
        if (sections.length === 0) sections.push({ title: 'Details', questions: [] });
        sections[sections.length - 1].questions.push(item);
      }
    }
    return sections.filter((s) => s.questions.length > 0);
  };

  const validateQuestion = (q: FormQuestion): string | null => {
    if (q.sub_fields && q.sub_fields.length > 0) {
      for (const sf of q.sub_fields) {
        const key = `${q.id}__${sf.id}`;
        const v = typeof responses[key] === 'string' ? (responses[key] as string).trim() : '';
        if (q.required && !v) return `Please fill "${sf.label}" under "${q.label}".`;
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
    if (q.required && empty) return `Please answer the required question: "${q.label}"`;
    if (!empty && q.type === 'phone' && !/^[6-9]\d{9}$/.test(str)) {
      return `Please enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9 for "${q.label}".`;
    }
    if (!empty && q.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
      return `Please enter a valid email address for "${q.label}".`;
    }
    return null;
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDept || !selectedYear || !selectedSport) return;
    setSubmitError('');

    const existing = findExistingTeam(selectedSport.id, selectedDept, selectedYear);
    if (existing?.is_submitted) {
      setSubmitError('This sport has already been submitted and cannot be resubmitted.');
      return;
    }

    const customSchema = selectedSport.form_schema || [];
    const customQuestions = customSchema.filter((q) => q.type !== 'section');
    const hasCustomForm = customQuestions.length > 0;

    const filledPlayers = hasCustomForm
      ? []
      : playerDrafts.filter((p) => p.name.trim() && p.roll_no.trim());

    if (!hasCustomForm) {
      const minReq = selectedSport.min_players || 1;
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

    for (const q of customQuestions) {
      const err = validateQuestion(q);
      if (err) {
        setSubmitError(err);
        return;
      }
    }

    const ok = await confirm(
      `Once submitted, your ${selectedDept} (${selectedYear} Year) ${selectedSport.name} registration is final and cannot be resubmitted. Continue?`,
      { title: 'Submit Final Details', confirmLabel: 'Submit Final' }
    );
    if (!ok) return;

    setSubmitting(true);
    try {
      await submitDeptSportRegistration({
        sport_id: selectedSport.id,
        department: selectedDept,
        year: selectedYear,
        team_name: `${selectedDept} (${selectedYear})`,
        captain_name: userName,
        captain_email: userEmail,
        captain_phone: filledPlayers[0]?.phone || '',
        players: filledPlayers,
        form_responses: responses,
      });
      await onRefresh();
    } catch (err: any) {
      setSubmitError(err?.message || 'Submission failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-md items-center justify-center px-4">
        <p className="text-sm text-slate-500">Loading...</p>
      </main>
    );
  }

  // NOT LOGGED IN — Google Gmail Sign-In Screen
  if (!session) {
    return (
      <main className="mx-auto flex min-h-[65vh] max-w-md items-center px-4 py-12">
        <div className="panel w-full p-8 text-center shadow-lg">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Student / Captain Login
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Sign in with your Google (Gmail) account to select your Department, Year, and Sports registration form.
          </p>

          {loginErr && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {loginErr}
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            className="btn-primary mt-6 w-full py-3 text-sm font-semibold"
          >
            Continue with Google
          </button>
        </div>
      </main>
    );
  }

  // LOGGED IN — Header Bar
  const headerBar = (
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
      <div>
        <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
          Sports Registration Portal
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
          Welcome, {userName}
        </h1>
        <p className="text-xs text-slate-500">{userEmail}</p>
      </div>
      <button type="button" onClick={handleLogout} className="btn-secondary py-1.5 px-3.5 text-xs">
        <LogOut className="h-3.5 w-3.5" /> Sign Out
      </button>
    </div>
  );

  // STEP 1: DEPARTMENT PLAYCARDS
  if (!selectedDept) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {headerBar}
        <div className="mt-8 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Step 1: Select Your Department</h2>
            <p className="text-xs text-slate-500">Choose your department card to view years and available sports.</p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {departments.map((dept) => (
              <button
                key={dept}
                type="button"
                onClick={() => {
                  setSelectedDept(dept);
                  setSelectedYear(null);
                  setSelectedSport(null);
                }}
                className="panel flex flex-col items-center gap-3 p-6 text-center transition-all hover:-translate-y-0.5 hover:border-slate-900 hover:shadow-md"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800">
                  <Building2 className="h-6 w-6" />
                </span>
                <span className="text-base font-bold text-slate-900">{dept}</span>
              </button>
            ))}
          </div>
        </div>
      </main>
    );
  }

  // STEP 2: YEAR PLAYCARDS
  if (!selectedYear) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {headerBar}
        <div className="mt-8 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedDept(null)}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Departments
            </button>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Step 2: Select Year — {selectedDept}
              </h2>
              <p className="text-xs text-slate-500">Choose your year to see available sports forms.</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {years.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  setSelectedYear(yr);
                  setSelectedSport(null);
                }}
                className="panel flex items-center gap-3.5 p-5 text-left transition-all hover:-translate-y-0.5 hover:border-slate-900 hover:shadow-md"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800">
                  <YearIcon label={yr} className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-base font-bold text-slate-900">{yr} Year</p>
                  <p className="text-xs text-slate-500">{selectedDept}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </main>
    );
  }

  // STEP 3: AVAILABLE SPORTS PLAYCARDS
  if (!selectedSport) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        {headerBar}
        <div className="mt-8 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedYear(null)}
              className="btn-secondary py-1.5 px-3 text-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> {selectedDept} Years
            </button>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Step 3: Available Sports — {selectedDept} ({selectedYear} Year)
              </h2>
              <p className="text-xs text-slate-500">
                Open a sport to fill its registration form. Submitted sports are locked permanently.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {publishedSports.map((sp) => {
              const existing = findExistingTeam(sp.id, selectedDept, selectedYear);
              const isSubmitted = Boolean(existing?.is_submitted);
              return (
                <button
                  key={sp.id}
                  type="button"
                  onClick={() => setSelectedSport(sp)}
                  className="panel flex flex-col justify-between p-5 text-left transition-all hover:border-slate-900 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <SportIconBadge name={sp.name} size="lg" />
                      <div>
                        <h3 className="text-base font-semibold text-slate-900">{sp.name}</h3>
                        <p className="text-[11px] uppercase tracking-wider text-slate-500">
                          {sp.gender_category} · {sp.min_players}–{sp.max_players} players
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                    {isSubmitted ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800">
                        <Check className="h-3.5 w-3.5" /> Submitted (View)
                      </span>
                    ) : sp.registration_open ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900 px-3 py-1 text-[11px] font-semibold text-white">
                        <FileText className="h-3.5 w-3.5" /> Fill Form →
                      </span>
                    ) : (
                      <span className="rounded-full border border-slate-200 px-3 py-1 text-[11px] text-slate-500">
                        Closed
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
            {publishedSports.length === 0 && (
              <div className="panel col-span-full py-12 text-center text-sm text-slate-500">
                No sports are published yet. Please check back soon.
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  // STEP 4: SELECTED SPORT — EITHER READ-ONLY SUBMITTED VIEW OR EDITABLE FORM
  const existingTeam = findExistingTeam(selectedSport.id, selectedDept, selectedYear);
  const isFinal = Boolean(existingTeam?.is_submitted);
  const roster = existingTeam ? data.players.filter((p) => p.team_id === existingTeam.id) : [];
  const customQuestions = selectedSport.form_schema || [];
  const minRequired = selectedSport.min_players || 1;
  const maxTotal = selectedSport.max_players || 15;

  return (
    <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      {headerBar}

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => setSelectedSport(null)}
          className="btn-secondary py-1.5 px-3 text-xs"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Sports
        </button>
        <div className="flex items-center gap-2.5">
          <SportIconBadge name={selectedSport.name} size="sm" />
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              {selectedSport.name} ({selectedSport.gender_category})
            </h2>
            <p className="text-xs text-slate-500">
              {selectedDept} · {selectedYear} Year
            </p>
          </div>
        </div>
      </div>

      {isFinal && existingTeam ? (
        /* LOCKED READ-ONLY SUBMISSION VIEW (NO RESUBMISSION) */
        <div className="mt-6 space-y-6">
          <div className="panel flex items-center gap-3 border-emerald-200 bg-emerald-50/50 px-5 py-4">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Already Submitted (Final &amp; Locked)
              </p>
              <p className="text-xs text-slate-600">
                Submitted by <strong>{existingTeam.captain_email}</strong>
                {existingTeam.submitted_at
                  ? ` on ${new Date(existingTeam.submitted_at).toLocaleString()}`
                  : ''}
                . Resubmission is not allowed.
              </p>
            </div>
          </div>

          {roster.length > 0 && (
            <div className="panel overflow-hidden">
              <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700">
                Submitted Squad ({roster.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-100 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">#</th>
                      <th className="px-4 py-2.5">Name</th>
                      <th className="px-4 py-2.5">Roll Number</th>
                      <th className="px-4 py-2.5">Phone</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {roster.map((p, i) => (
                      <tr key={p.id}>
                        <td className="px-4 py-2.5 text-slate-500">{i + 1}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{p.name}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{p.roll_no}</td>
                        <td className="px-4 py-2.5 text-xs text-slate-600">{p.phone || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {customQuestions.length > 0 && (
            <div className="space-y-4">
              {splitIntoSections(customQuestions).map((sec, sIdx) => (
                <div key={sIdx} className="panel space-y-3 p-5">
                  <div className="border-b border-slate-100 pb-2">
                    <h3 className="text-sm font-semibold text-slate-900">{sec.title}</h3>
                    {sec.description && <p className="mt-0.5 text-xs text-slate-500">{sec.description}</p>}
                  </div>
                  {sec.questions.map((q) => {
                    if (q.sub_fields && q.sub_fields.length > 0) {
                      const summary = q.sub_fields
                        .map((sf) => {
                          const v = existingTeam.form_responses?.[`${q.id}__${sf.id}`];
                          const text = Array.isArray(v) ? v.join(', ') : v || '—';
                          return `${sf.label}: ${text}`;
                        })
                        .join(' · ');
                      return (
                        <div key={q.id} className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
                          <p className="text-xs font-medium text-slate-500">{q.label}</p>
                          <p className="mt-0.5 text-sm text-slate-900">{summary}</p>
                        </div>
                      );
                    }
                    const ans = existingTeam.form_responses?.[q.id];
                    const display = Array.isArray(ans) ? ans.join(', ') : ans || '—';
                    return (
                      <div key={q.id} className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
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
      ) : !selectedSport.registration_open ? (
        <div className="panel mt-6 p-10 text-center text-sm text-slate-500">
          Registration is currently closed for {selectedSport.name}.
        </div>
      ) : (
        /* EDITABLE FORM (ONE-TIME SUBMISSION ONLY) */
        <form onSubmit={handleFinalSubmit} noValidate className="mt-6 space-y-6">
          <div className="panel flex items-center gap-2.5 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
            <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" />
            <span>
              Submitting as <strong>{userEmail}</strong>. Once submitted, this form is final and cannot be resubmitted.
            </span>
          </div>

          {customQuestions.length === 0 && (
            <div className="panel space-y-4 p-5">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Player Slots ({playerDrafts.length} total)
                </h3>
                <p className="text-xs text-slate-500">
                  First <strong>{minRequired}</strong> players are required (*). Remaining{' '}
                  {Math.max(0, maxTotal - minRequired)} slots are optional.
                </p>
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
                        {idx === 0 ? 'Captain' : `Player ${idx + 1}`}
                        {isReq && <span className="ml-0.5 text-red-600">*</span>}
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
                            prev.map((row, i) => (i === idx ? { ...row, roll_no: e.target.value } : row))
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

          {customQuestions.length > 0 && (() => {
            const sections = splitIntoSections(customQuestions);
            if (sections.length === 0) return null;
            const activeSec = sections[Math.min(currentSectionIdx, sections.length - 1)];
            const isFirst = currentSectionIdx === 0;
            const isLast = currentSectionIdx >= sections.length - 1;
            return (
              <div className="panel space-y-5 p-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">{activeSec.title}</h3>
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
                      {q.description && <p className="text-xs text-slate-500">{q.description}</p>}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {q.sub_fields.map((sf) => {
                          const key = `${q.id}__${sf.id}`;
                          const v = typeof responses[key] === 'string' ? (responses[key] as string) : '';
                          if (sf.type === 'dropdown') {
                            return (
                              <select
                                key={sf.id}
                                value={v}
                                onChange={(e) => setResponses((prev) => ({ ...prev, [key]: e.target.value }))}
                                className="input-field text-xs"
                                required={q.required}
                              >
                                <option value="">{sf.label}</option>
                                {(sf.options || []).filter(Boolean).map((opt) => (
                                  <option key={opt} value={opt}>{opt}</option>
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
                                onChange={(e) => setResponses((prev) => ({ ...prev, [key]: e.target.value }))}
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
                      onChange={(val) => setResponses((prev) => ({ ...prev, [q.id]: val }))}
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
      {question.description && <p className="text-xs text-slate-500">{question.description}</p>}

      {question.type === 'short_text' && (
        <input value={strVal} onChange={(e) => onChange(e.target.value)} className="input-field" required={question.required} />
      )}
      {question.type === 'long_text' && (
        <textarea rows={3} value={strVal} onChange={(e) => onChange(e.target.value)} className="input-field resize-none" required={question.required} />
      )}
      {question.type === 'number' && (
        <input type="number" value={strVal} onChange={(e) => onChange(e.target.value)} className="input-field max-w-xs" required={question.required} />
      )}
      {question.type === 'email' && (
        <input type="email" value={strVal} onChange={(e) => onChange(e.target.value)} className="input-field max-w-md" required={question.required} />
      )}
      {question.type === 'phone' && (
        <div className="space-y-1">
          <input
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={strVal}
            onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 10))}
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
        <input type="date" value={strVal} onChange={(e) => onChange(e.target.value)} className="input-field max-w-xs" required={question.required} />
      )}
      {question.type === 'dropdown' && (
        <select value={strVal} onChange={(e) => onChange(e.target.value)} className="input-field max-w-md" required={question.required}>
          <option value="">Select an option</option>
          {(question.options || []).map((opt) => (
            <option key={opt} value={opt}>{opt}</option>
          ))}
        </select>
      )}
      {question.type === 'multiple_choice' && (
        <div className="space-y-1.5 pt-1">
          {(question.options || []).map((opt) => (
            <label key={opt} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="radio" name={question.id} checked={strVal === opt} onChange={() => onChange(opt)} required={question.required} />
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
                  onChange={() => onChange(checked ? arrVal.filter((x) => x !== opt) : [...arrVal, opt])}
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
