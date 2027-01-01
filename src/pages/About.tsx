import { Flame, Shield, Users, MapPin } from 'lucide-react';

const PATRONS = [
  { role: 'Chief Patron', name: 'Sri. R. Venkat Rao', title: 'Chairman' },
  { role: 'Patron', name: 'Sri. R. Anup Chakravarthy', title: 'Secretary & Correspondent' },
  { role: 'Co-Patron', name: 'Sri. J. Srikar', title: 'Joint Secretary' },
  { role: 'Principal', name: 'Dr. K. Sadasiva Rao', title: 'SIIET' },
];

const FACULTY_HEADS = [
  { name: 'PD Rama Krishna', role: 'Physical Director' },
  { name: 'Dr. G. Aruna Giri', role: 'Faculty Sports Head' },
  { name: 'Dr. B. Babu Rao', role: 'Faculty Sports Head' },
  { name: 'PD Narasimha & PD Suresh', role: 'Physical Directors' },
];

export default function About() {
  return (
    <main>
      {/* Hero Band */}
      <section className="band-blush border-b border-rose-100 px-4 py-12 sm:py-16">
        <div className="mx-auto max-w-5xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-1 text-xs font-semibold uppercase tracking-wider text-slate-700 shadow-sm">
            <Flame className="h-3.5 w-3.5" />
            Department of Physical Education
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            About Annual Sports Meet
          </h1>
          <p className="mx-auto mt-4 max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
            Sri Indu Institute of Engineering &amp; Technology (UGC Autonomous, NBA &amp; NAAC A+ Accredited, Affiliated to JNTUH Hyderabad) proudly hosts the Annual Sports Meet 2026–2027 — bringing together student athletes across every department to celebrate teamwork, discipline, and sportsmanship.
          </p>
        </div>
      </section>

      {/* Highlights Band */}
      <section className="band-white border-b border-slate-200 px-4 py-12 sm:px-6">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-6 md:grid-cols-3">
          {[
            {
              Icon: Shield,
              title: '25 Years of Legacy',
              body: 'A celebrated annual tradition featuring the Torch Relay by JNTU-represented athletes, Pledge of Honor, Sports Oath, and Department March Past.',
            },
            {
              Icon: Users,
              title: 'Inclusive Competition',
              body: '10 official inter-department Men & Women events including Cricket, Volleyball, Kabaddi, Kho-Kho, Basketball, Throwball, and Tug of War.',
            },
            {
              Icon: MapPin,
              title: 'Dedicated Campus Grounds',
              body: 'Main Cricket Ground, Indoor Stadium, Basketball Court, dedicated Volleyball Courts, Kabaddi Mats, Kho-Kho Ground, and Central Lawn.',
            },
          ].map(({ Icon, title, body }) => (
            <div key={title} className="panel p-6">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
                <Icon className="h-5 w-5" />
              </span>
              <h2 className="mt-4 text-lg font-semibold text-slate-900">{title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Leadership & Faculty Band */}
      <section className="band-slate px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-6xl space-y-10">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Patrons &amp; Leadership</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {PATRONS.map((p) => (
                <div key={p.name} className="panel border-t-4 border-t-slate-900 p-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    {p.role}
                  </p>
                  <p className="mt-1.5 text-base font-bold text-slate-900">{p.name}</p>
                  <p className="mt-0.5 text-xs text-slate-500">{p.title}</p>
                </div>
              ))}
            </div>
          </div>

          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Physical Education &amp; Sports Heads
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {FACULTY_HEADS.map((f) => (
                <div key={f.name} className="panel border-t-4 border-t-slate-900 p-5">
                  <p className="text-base font-bold text-slate-900">{f.name}</p>
                  <p className="mt-1 text-xs text-slate-500">{f.role}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
