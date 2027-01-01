import { useState } from 'react';
import { ShieldCheck, KeyRound } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { claimAdminAccess } from '../lib/store';

interface AdminLoginProps {
  signedInEmail?: string;
  onClaimedAdmin?: () => Promise<void>;
  onPreviewEnter: () => void;
}

export default function AdminLogin({
  signedInEmail,
  onClaimedAdmin,
  onPreviewEnter,
}: AdminLoginProps) {
  const [inviteCode, setInviteCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    if (!supabase) return;
    setError('');
    setLoading(true);
    const { error: authErr } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/admin` },
    });
    if (authErr) {
      setError(authErr.message);
      setLoading(false);
    }
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await claimAdminAccess(inviteCode, displayName);
      if (onClaimedAdmin) await onClaimedAdmin();
    } catch (err: any) {
      setError(err?.message || 'Invalid access code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md items-center px-4 py-12">
      <div className="panel w-full p-8 text-center">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-900">
          {signedInEmail ? <KeyRound className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
        </div>

        {isSupabaseConfigured && signedInEmail ? (
          <>
            <h1 className="mt-4 text-xl font-semibold text-slate-900">First-Time Admin Setup</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              Signed in as <span className="font-medium text-slate-900">{signedInEmail}</span>. Enter the admin access code once — you will not be asked again.
            </p>
            <form onSubmit={handleClaim} className="mt-5 space-y-3 text-left">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Your Name</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="input-field"
                  placeholder="How AI & notes should greet you"
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Admin Access Code</label>
                <input
                  type="password"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  className="input-field"
                  placeholder="Enter one-time access code"
                  required
                />
              </div>
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
                {loading ? 'Verifying...' : 'Activate Admin Access'}
              </button>
              <button
                type="button"
                onClick={() => supabase?.auth.signOut()}
                className="btn-secondary w-full py-2 text-xs"
              >
                Use another account
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="mt-4 text-xl font-semibold text-slate-900">Admin Console</h1>
            <p className="mt-1.5 text-sm text-slate-600">
              {isSupabaseConfigured
                ? 'Sign in with Google. First-time admins enter the invite code once; returning admins enter directly.'
                : 'Local Preview Mode — enter directly to test all features, Excel import/export, matchmaking, shared notes, and AI search.'}
            </p>

            {error && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="mt-6 space-y-2">
              {isSupabaseConfigured ? (
                <>
                  <button onClick={onPreviewEnter} className="btn-primary w-full py-2.5">
                    Enter Admin (Testing)
                  </button>
                  <button onClick={handleGoogleSignIn} disabled={loading} className="btn-secondary w-full py-2.5">
                    {loading ? 'Redirecting...' : 'Continue with Google'}
                  </button>
                </>
              ) : (
                <button onClick={onPreviewEnter} className="btn-primary w-full py-2.5">
                  Enter Admin Preview
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}
