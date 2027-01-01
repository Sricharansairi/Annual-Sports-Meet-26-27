import { useState, useMemo } from 'react';
import {
  Search,
  Trophy,
  X,
  ArrowUpRight,
  UserPlus,
  CheckCircle2,
  Upload,
  Sparkles,
} from 'lucide-react';
import { SportIconBadge } from '../components/SportIcon';
import AthletePortraitFrame from '../components/AthletePortraitFrame';
import { loadApplications, submitPlayerApplication } from '../lib/rolesStore';
import { processAthletePortrait } from '../lib/portraitProcessor';
import type { AppDataState } from '../types';

interface PlayersProps {
  data: AppDataState;
}

interface AthleteProfile {
  id: string;
  name: string;
  rollNo: string;
  department: string;
  year: string;
  sport: string;
  // Note: role is optional and only shown if provided
  role?: string;
  jersey: string;
  photoUrl?: string;
  bio: string;
  highlights: string[];
  trophies: number;
  matches: number;
  isFeatured?: boolean;
}

const FEATURED_PORTFOLIOS: AthleteProfile[] = [
  {
    id: 'feat-1',
    name: 'Bharath Kumar',
    rollNo: '25X31A0501',
    department: 'CSE',
    year: '1st',
    sport: 'Cricket',
    role: '',
    jersey: '07',
    bio: 'Led Department of CSE to the 1st Year Cricket (Men) championship title at Lakshya 2026, helping CSE secure the Overall Championship Trophy with 7 titles.',
    highlights: ['Winner — 1st Year Cricket (M) 2026', 'CSE Overall Champions (7 Trophies)'],
    trophies: 2,
    matches: 8,
    isFeatured: true,
  },
  {
    id: 'feat-2',
    name: 'P. Anusha',
    rollNo: '25X31A05L4',
    department: 'CSE',
    year: '1st',
    sport: 'Kho-Kho',
    role: '',
    jersey: '10',
    bio: 'Anchored the CSE Women Kho-Kho squad to a commanding victory in Lakshya 2026 while also standing out in inter-department Chess competitions.',
    highlights: ['Winner — 1st Year Kho-Kho (W) 2026', 'Standout Player — Chess (W)'],
    trophies: 2,
    matches: 10,
    isFeatured: true,
  },
  {
    id: 'feat-3',
    name: 'Varsha Goud',
    rollNo: '23X31A7201',
    department: 'AI&DS',
    year: '3rd',
    sport: 'Tug of War',
    role: '',
    jersey: '01',
    bio: 'Core Committee Sports Head and 3rd Year Tug of War (Women) Champion captain, inspiring participation across every department.',
    highlights: ['Winner — 3rd Year Tug of War (W) 2026', 'Core Committee Sports Head'],
    trophies: 3,
    matches: 12,
    isFeatured: true,
  },
  {
    id: 'feat-4',
    name: 'Shiva',
    rollNo: '23X31A0415',
    department: 'ECE',
    year: '3rd',
    sport: 'Volleyball',
    role: '',
    jersey: '09',
    bio: 'Guided ECE to a thrilling 3rd Year Volleyball (Men) championship finish at Lakshya 2026 against CSE in a packed campus final.',
    highlights: ['Winner — 3rd Year Volleyball (M) 2026', 'Finals Top Scorer'],
    trophies: 1,
    matches: 9,
    isFeatured: true,
  },
  {
    id: 'feat-5',
    name: 'Ravi',
    rollNo: '23X31A6692',
    department: 'AIML',
    year: '3rd',
    sport: 'Cricket',
    role: '',
    jersey: '18',
    bio: 'Captained AIML to the 3rd Year Cricket (Men) championship trophy at Lakshya 2026, spearheading one of the strongest senior line-ups on campus.',
    highlights: ['Winner — 3rd Year Cricket (M) 2026', 'AIML 3-Trophy Campaign'],
    trophies: 2,
    matches: 11,
    isFeatured: true,
  },
  {
    id: 'feat-6',
    name: 'Afreen',
    rollNo: '23X31A7214',
    department: 'AI&DS',
    year: '3rd',
    sport: 'Throwball',
    role: '',
    jersey: '05',
    bio: 'Led the AI&DS Women Throwball squad to victory in the 3rd Year finals of Lakshya 2026 with undefeated momentum through the knockout rounds.',
    highlights: ['Winner — 3rd Year Throwball (W) 2026', 'Undefeated Tournament Run'],
    trophies: 1,
    matches: 7,
    isFeatured: true,
  },
];

export default function Players({ data }: PlayersProps) {
  const [search, setSearch] = useState('');
  const [sportFilter, setSportFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [yearFilter, setYearFilter] = useState('all');
  const [selected, setSelected] = useState<AthleteProfile | null>(null);

  // Apply as Player Modal state
  const [showApply, setShowApply] = useState(false);
  const [appSent, setAppSent] = useState(false);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [photoStatus, setPhotoStatus] = useState('');
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);
  const [appForm, setAppForm] = useState({
    name: '',
    email: '',
    roll_no: '',
    department: 'CSE',
    year: '1st',
    sport_name: data.sports[0]?.name || 'Cricket',
    phone: '',
    bio: '',
    photo_url: '',
  });

  const handlePhotoUpload = async (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    setPhotoProcessing(true);
    setPhotoStatus('Starting AI portrait processor...');
    try {
      const { dataUrl, bgRemoved } = await processAthletePortrait(file, {
        removeBackground: autoRemoveBg,
        onProgress: (s) => setPhotoStatus(s),
      });
      setAppForm((prev) => ({ ...prev, photo_url: dataUrl }));
      setPhotoStatus(
        bgRemoved ? 'Background removed & framed!' : 'Photo optimized & framed.'
      );
    } finally {
      setPhotoProcessing(false);
    }
  };

  const athletes = useMemo<AthleteProfile[]>(() => {
    const sportName = (id: string) => data.sports.find((s) => s.id === id)?.name || 'Athletics';
    const approvedApps: AthleteProfile[] = loadApplications()
      .filter((a) => a.status === 'approved')
      .map((a, idx) => ({
        id: `approved-${a.id}`,
        name: a.name,
        rollNo: a.roll_no,
        department: a.department,
        year: a.year,
        sport: a.sport_name,
        role: '',
        jersey: String((idx % 99) + 1).padStart(2, '0'),
        photoUrl: a.photo_url,
        bio: a.bio || `Verified ${a.sport_name} athlete representing ${a.department}.`,
        highlights: [`Approved Athlete — ${a.sport_name}`, `${a.department} · ${a.year} Year`],
        trophies: 0,
        matches: 0,
      }));
    const dynamic: AthleteProfile[] = data.players.slice(0, 36).map((p, idx) => ({
      id: `live-${p.id}`,
      name: p.name,
      rollNo: p.roll_no,
      department: p.department || 'General',
      year: p.year || '1st',
      sport: sportName(p.sport_id),
      role: '',
      jersey: String((idx % 99) + 1).padStart(2, '0'),
      bio: `${p.name} (${p.roll_no}) competes for ${p.department} (${p.year} Year) in ${sportName(p.sport_id)} at the Sri Indu Annual Sports Meet 2026–2027.`,
      highlights: [
        `${p.is_captain ? 'Team Captain' : 'Official Player'} — ${sportName(p.sport_id)}`,
        `${p.department} · ${p.year} Year Squad`,
      ],
      trophies: p.is_captain ? 1 : 0,
      matches: 0,
    }));

    return [...approvedApps, ...FEATURED_PORTFOLIOS, ...dynamic];
  }, [data.players, data.sports, appSent]);

  const sports = useMemo(() => Array.from(new Set(athletes.map((a) => a.sport))).sort(), [athletes]);
  const depts = useMemo(() => Array.from(new Set(athletes.map((a) => a.department))).sort(), [athletes]);
  const years = useMemo(() => Array.from(new Set(athletes.map((a) => a.year))).sort(), [athletes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return athletes.filter((a) => {
      if (sportFilter !== 'all' && a.sport !== sportFilter) return false;
      if (deptFilter !== 'all' && a.department !== deptFilter) return false;
      if (yearFilter !== 'all' && a.year !== yearFilter) return false;
      if (
        q &&
        !`${a.name} ${a.rollNo} ${a.department} ${a.sport} ${a.role}`.toLowerCase().includes(q)
      )
        return false;
      return true;
    });
  }, [athletes, search, sportFilter, deptFilter, yearFilter]);

  const handleApplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submitPlayerApplication(appForm);
    setAppSent(true);
    setTimeout(() => {
      setAppSent(false);
      setShowApply(false);
      setPhotoStatus('');
      setAppForm({
        name: '',
        email: '',
        roll_no: '',
        department: 'CSE',
        year: '1st',
        sport_name: data.sports[0]?.name || 'Cricket',
        phone: '',
        bio: '',
        photo_url: '',
      });
    }, 1800);
  };

  return (
    <main>
      {/* Clean Unclipped Editorial Hero Band */}
      <section className="band-blush border-b border-slate-200/70 px-4 pt-14 pb-12 sm:px-6 sm:pt-16">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 sm:flex-row sm:items-end">
          <div className="text-center sm:text-left">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              Sri Indu Athletics · 2026–2027
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Players &amp; Athletes
            </h1>
            <p className="mt-2.5 max-w-xl text-sm text-slate-600 sm:text-base">
              Clean framed athlete portfolios featuring AI background-removed portraits, captains, and verified players.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowApply(true)}
            className="inline-flex shrink-0 items-center gap-2 rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800"
          >
            <UserPlus className="h-4 w-4" />
            Apply as Player
          </button>
        </div>
      </section>

      {/* Filter & Framed Portfolio Grid */}
      <section className="band-slate min-h-[60vh] px-4 py-10 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-8">
          <div className="panel grid grid-cols-1 gap-3 p-4 sm:grid-cols-4">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or roll no..."
                className="input-field pl-9 text-xs"
              />
            </div>
            <select value={sportFilter} onChange={(e) => setSportFilter(e.target.value)} className="input-field text-xs">
              <option value="all">All Sports</option>
              {sports.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="input-field text-xs">
              <option value="all">All Departments</option>
              {depts.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} className="input-field text-xs">
              <option value="all">All Years</option>
              {years.map((y) => <option key={y} value={y}>{y} Year</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((athlete) => (
              <button
                key={athlete.id}
                type="button"
                onClick={() => setSelected(athlete)}
                className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-slate-400 hover:shadow-xl"
              >
                {/* Framed Geometric Athlete Portrait Header */}
                <div className="relative flex flex-col items-center justify-center border-b border-slate-100 bg-white px-4 pt-6 pb-5">
                  <div className="mb-3 flex w-full items-center justify-between">
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-700">
                      {athlete.department} · {athlete.year}
                    </span>
                  </div>

                  <div className="transition-transform duration-300 group-hover:scale-[1.03]">
                    <AthletePortraitFrame
                      src={athlete.photoUrl}
                      alt={athlete.name}
                      jersey={athlete.jersey}
                      size="md"
                    />
                  </div>
                </div>

                {/* Clean Card Body */}
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {athlete.sport}
                        {athlete.role ? ` · ${athlete.role}` : ''}
                      </span>
                      <SportIconBadge name={athlete.sport} size="sm" />
                    </div>
                    <h2 className="mt-1.5 text-xl font-bold tracking-tight text-slate-900">
                      {athlete.name}
                    </h2>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                      {athlete.bio}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                    <span className="font-mono text-[11px] text-slate-400">{athlete.rollNo}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-slate-900 transition-transform group-hover:translate-x-0.5">
                      Portfolio <ArrowUpRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Light Split-Screen Portfolio Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            className="grid max-h-[90vh] w-full max-w-4xl grid-cols-1 overflow-y-auto rounded-3xl bg-white shadow-2xl md:grid-cols-12"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Left Clean Portrait Panel */}
            <div className="relative flex min-h-[260px] flex-col justify-between border-b border-slate-200 bg-[#f6f8fc] p-8 md:col-span-5 md:border-b-0 md:border-r">
              <div className="relative z-10 flex items-center justify-between">
                <span className="rounded-full border border-slate-300 bg-white px-3 py-1 text-[11px] font-semibold text-slate-800">
                  {selected.department}
                </span>
                <span className="text-xs font-medium text-slate-500">{selected.year} Year</span>
              </div>

              <div className="relative z-10 my-6 flex justify-center">
                <AthletePortraitFrame
                  src={selected.photoUrl}
                  alt={selected.name}
                  jersey={selected.jersey}
                  size="lg"
                />
              </div>

              <div className="relative z-10 grid grid-cols-2 gap-3 border-t border-slate-200 pt-4 text-center">
                <div>
                  <p className="text-2xl font-bold text-slate-900">{selected.trophies}</p>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">Trophies</p>
                </div>
                <div>
                  <p className="text-2xl font-bold text-slate-900">{selected.matches || '—'}</p>
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">Matches</p>
                </div>
              </div>
            </div>

            {/* Right Story Column */}
            <div className="flex flex-col justify-between p-7 sm:p-9 md:col-span-7">
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <SportIconBadge name={selected.sport} size="sm" />
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {selected.sport}
                        {selected.role ? ` · ${selected.role}` : ''}
                      </p>
                      <h2 className="text-3xl font-bold tracking-tight text-slate-900">
                        {selected.name}
                      </h2>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="rounded-full border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-sm leading-relaxed text-slate-600">{selected.bio}</p>

                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Highlights
                  </h3>
                  <ul className="mt-2.5 space-y-2">
                    {selected.highlights.map((h) => (
                      <li
                        key={h}
                        className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800"
                      >
                        <Trophy className="h-4 w-4 shrink-0 text-amber-500" />
                        <span>{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
                <span>
                  Roll No: <strong className="font-mono text-slate-900">{selected.rollNo}</strong>
                </span>
                <span>Sri Indu Institute of Engineering &amp; Technology</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Apply as Player Modal -> goes directly to Admin Roles → Applications */}
      {showApply && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-sm"
          onClick={() => setShowApply(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Apply as Player</h2>
                <p className="text-xs text-slate-500">
                  Upload your photo — AI removes the background and frames it automatically.
                </p>
              </div>
              <button type="button" onClick={() => setShowApply(false)} className="text-slate-400 hover:text-slate-900">
                <X className="h-4 w-4" />
              </button>
            </div>

            {appSent ? (
              <div className="flex items-center gap-3 py-10 text-sm font-medium text-emerald-800">
                <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                <span>Application submitted! You will receive a notification after review.</span>
              </div>
            ) : (
              <form onSubmit={handleApplySubmit} className="mt-4 space-y-3.5">
                {/* Live AI Background Removal Photo Uploader */}
                <div className="flex flex-col items-center gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row">
                  <AthletePortraitFrame
                    src={appForm.photo_url || undefined}
                    alt="Preview"
                    size="sm"
                  />
                  <div className="flex-1 space-y-2 text-center sm:text-left">
                    <p className="text-xs font-semibold text-slate-900">
                      Athlete Photo
                    </p>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-900">
                      <Upload className="h-3.5 w-3.5" />
                      {photoProcessing
                        ? 'Processing...'
                        : appForm.photo_url
                        ? 'Change Photo'
                        : 'Upload Photo'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={photoProcessing}
                        onChange={(e) => {
                          handlePhotoUpload(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <label className="flex items-center justify-center gap-1.5 text-[11px] text-slate-600 sm:justify-start">
                      <input
                        type="checkbox"
                        checked={autoRemoveBg}
                        onChange={(e) => setAutoRemoveBg(e.target.checked)}
                      />
                      <Sparkles className="h-3 w-3 text-slate-500" />
                      Auto remove background with AI
                    </label>
                    {photoStatus && (
                      <p className="text-[11px] font-medium text-slate-700">{photoStatus}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <input
                    value={appForm.name}
                    onChange={(e) => setAppForm({ ...appForm, name: e.target.value })}
                    placeholder="Full Name *"
                    className="input-field text-xs"
                    required
                  />
                  <input
                    type="email"
                    value={appForm.email}
                    onChange={(e) => setAppForm({ ...appForm, email: e.target.value })}
                    placeholder="Gmail Address *"
                    className="input-field text-xs"
                    required
                  />
                  <input
                    value={appForm.roll_no}
                    onChange={(e) => setAppForm({ ...appForm, roll_no: e.target.value })}
                    placeholder="Roll Number *"
                    className="input-field text-xs uppercase"
                    required
                  />
                  <input
                    value={appForm.phone}
                    onChange={(e) =>
                      setAppForm({ ...appForm, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
                    }
                    placeholder="Mobile Number"
                    className="input-field text-xs"
                  />
                  <select
                    value={appForm.department}
                    onChange={(e) => setAppForm({ ...appForm, department: e.target.value })}
                    className="input-field text-xs"
                  >
                    {['CSE', 'ECE', 'EEE', 'MECH', 'AIML', 'DS', 'AI&DS', 'IT', 'Cyber Security'].map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  <select
                    value={appForm.year}
                    onChange={(e) => setAppForm({ ...appForm, year: e.target.value })}
                    className="input-field text-xs"
                  >
                    {['1st', '2nd', '3rd', '4th'].map((y) => (
                      <option key={y} value={y}>{y} Year</option>
                    ))}
                  </select>
                </div>
                <select
                  value={appForm.sport_name}
                  onChange={(e) => setAppForm({ ...appForm, sport_name: e.target.value })}
                  className="input-field text-xs"
                >
                  {(data.sports.length > 0
                    ? data.sports.map((s) => s.name)
                    : ['Cricket', 'Volleyball', 'Kabaddi', 'Kho-Kho', 'Basketball', 'Throwball', 'Tug of War']
                  ).map((name) => (
                    <option key={name} value={name}>{name}</option>
                  ))}
                </select>
                <textarea
                  rows={3}
                  value={appForm.bio}
                  onChange={(e) => setAppForm({ ...appForm, bio: e.target.value })}
                  placeholder="Experience, position, or past achievements..."
                  className="input-field resize-none text-xs"
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button type="button" onClick={() => setShowApply(false)} className="btn-secondary py-1.5 px-3 text-xs">
                    Cancel
                  </button>
                  <button type="submit" disabled={photoProcessing} className="btn-primary py-1.5 px-4 text-xs">
                    Submit Application
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
