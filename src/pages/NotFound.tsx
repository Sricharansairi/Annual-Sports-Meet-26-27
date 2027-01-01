import { Link } from 'react-router-dom';
import { Home, ArrowLeft, Compass } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="band-slate flex min-h-[65vh] items-center justify-center px-4 py-16">
      <div className="panel w-full max-w-lg p-10 text-center shadow-lg">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-700">
          <Compass className="h-7 w-7" />
        </div>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
          Error 404
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900">
          Page Not Found
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          The page you are looking for doesn&apos;t exist, may have been moved, or the link might be mistyped.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Link to="/" className="btn-primary px-5 py-2.5 text-sm">
            <Home className="h-4 w-4" /> Go to Home
          </Link>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="btn-secondary px-5 py-2.5 text-sm"
          >
            <ArrowLeft className="h-4 w-4" /> Go Back
          </button>
        </div>
      </div>
    </main>
  );
}
