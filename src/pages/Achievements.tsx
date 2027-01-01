import { Trophy, Award, Medal } from 'lucide-react';

const TROPHY_TALLY = [
  { dept: 'CSE', trophies: 7, note: 'Overall Championship Winner' },
  { dept: 'AI&DS', trophies: 3, note: 'Strong Senior Contingent' },
  { dept: 'DS', trophies: 3, note: 'Consistent Across Formats' },
  { dept: 'AIML', trophies: 3, note: 'Cricket, Kho-Kho & Tug of War' },
  { dept: 'Cyber Security', trophies: 1, note: 'Tug of War (M) Champion' },
  { dept: 'ECE', trophies: 1, note: 'Volleyball (M) Champion' },
  { dept: 'IOT', trophies: 1, note: 'Rising Department' },
];

const YEAR_HIGHLIGHTS = [
  {
    year: '1st Year',
    items: [
      { sport: 'Cricket (Men)', winner: 'CSE (Bharath Kumar)', runner: 'AIML (D. Pavan)' },
      { sport: 'Kho-Kho (Women)', winner: 'CSE (P. Anusha)', runner: 'ECE (L. Sakshitha Reddy)' },
      { sport: 'Tug of War (Men)', winner: 'Cyber Security (Chandra Shekar)', runner: '—' },
      { sport: 'Tug of War (Women)', winner: '—', runner: 'Cyber Security (Dhruva Thara)' },
    ],
  },
  {
    year: '2nd Year',
    items: [
      { sport: 'Volleyball (Men)', winner: 'AIML (Charan Kumar Goud)', runner: 'DS (Sridhar)' },
      { sport: 'Kho-Kho (Men)', winner: 'DS (Vittal)', runner: 'AIML (J. Karthik Reddy)' },
      { sport: 'Tug of War (Men)', winner: 'AIML (J. Karthik Reddy)', runner: 'DS (B. Sandeep)' },
      { sport: 'Tug of War (Women)', winner: 'CSE (Y. Nandini)', runner: '—' },
    ],
  },
  {
    year: '3rd Year',
    items: [
      { sport: 'Cricket (Men)', winner: 'AIML (Ravi)', runner: '—' },
      { sport: 'Volleyball (Men)', winner: 'ECE (Shiva)', runner: 'CSE (Sidhartha)' },
      { sport: 'Throwball (Women)', winner: 'AI&DS (Afreen)', runner: 'ECE (Charishma)' },
      { sport: 'Tug of War (Women)', winner: 'AI&DS (Varsha Goud)', runner: '—' },
    ],
  },
];

export default function Achievements() {
  const maxTrophies = 7;

  return (
    <main>
      {/* Hero Band */}
      <section className="band-blush border-b border-rose-100 px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-6xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-4 py-1 text-xs font-semibold uppercase tracking-wider text-amber-900">
            <Trophy className="h-3.5 w-3.5" />
            Lakshya 2026 Hall of Fame
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            Achievements &amp; Trophy Tally
          </h1>
          <p className="mx-auto mt-3 max-w-2xl text-sm text-slate-600 sm:text-base">
            Celebrating the departments and champions who defined Sri Indu&apos;s 25 Years of Legacy at Lakshya 2026.
          </p>
        </div>
      </section>

      {/* Champion Banner + Department Trophy Tally */}
      <section className="band-white border-b border-slate-200 px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-5xl space-y-8">
          <div className="flex flex-col items-center justify-between gap-6 rounded-3xl bg-gradient-to-r from-slate-900 via-slate-800 to-slate-700 p-8 text-white shadow-xl sm:flex-row">
            <div className="flex items-center gap-5">
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow-lg">
                <Trophy className="h-10 w-10" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-amber-300">
                  Overall Championship Trophy
                </p>
                <h2 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">
                  Department of CSE
                </h2>
                <p className="mt-1 text-sm text-slate-200">
                  Winner with <strong>7 Championship Trophies</strong> across Men &amp; Women categories
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-white/20 bg-white/10 px-6 py-4 text-center backdrop-blur-sm">
              <p className="text-4xl font-black text-amber-300">7</p>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                Trophies
              </p>
            </div>
          </div>

          {/* Horizontal Bar Tally */}
          <div className="panel space-y-4 p-6 sm:p-8">
            <h3 className="flex items-center gap-2 text-lg font-semibold text-slate-900">
              <Award className="h-5 w-5 text-slate-700" />
              Department Trophy Standings
            </h3>
            <div className="space-y-4">
              {TROPHY_TALLY.map((row, idx) => (
                <div key={row.dept} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2.5">
                      <span className="w-6 text-xs font-bold text-slate-400">#{idx + 1}</span>
                      <span className="font-semibold text-slate-900">{row.dept}</span>
                      <span className="hidden text-xs text-slate-500 sm:inline">· {row.note}</span>
                    </div>
                    <span className="font-bold text-slate-900">
                      {row.trophies} {row.trophies === 1 ? 'Trophy' : 'Trophies'}
                    </span>
                  </div>
                  <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-slate-900' : idx <= 3 ? 'bg-slate-700' : 'bg-slate-400'
                      }`}
                      style={{ width: `${(row.trophies / maxTrophies) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Year-wise Winners Grid */}
      <section className="band-slate px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-6">
          <h3 className="flex items-center gap-2 text-xl font-semibold text-slate-900">
            <Medal className="h-5 w-5 text-slate-700" />
            Year-wise Winners &amp; Runners-up
          </h3>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {YEAR_HIGHLIGHTS.map((group) => (
              <div key={group.year} className="panel overflow-hidden">
                <div className="border-b border-rose-100 bg-[#fcf4f2] px-5 py-3.5">
                  <h4 className="text-base font-bold text-slate-900">{group.year}</h4>
                </div>
                <div className="divide-y divide-slate-100 p-2">
                  {group.items.map((item) => (
                    <div key={item.sport} className="space-y-1 p-3">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {item.sport}
                      </p>
                      <p className="text-sm font-medium text-slate-900">
                        Winner: {item.winner}
                      </p>
                      <p className="text-xs text-slate-500">Runner: {item.runner}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
