import { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import Navbar from './components/Navbar';
import FloatingAI from './components/FloatingAI';
import ErrorBoundary from './components/ErrorBoundary';
import StatusBanner from './components/StatusBanner';
import { DialogProvider } from './components/AppDialog';
import Home from './pages/Home';
import Players from './pages/Players';
import Achievements from './pages/Achievements';
import About from './pages/About';
import Contact from './pages/Contact';
import NotFound from './pages/NotFound';
import ReviewFlipbook from './components/ReviewFlipbook';
import CaptainPortal from './pages/CaptainPortal';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import { fetchAllData, loadLocalState } from './lib/store';
import { incrementSiteVisit, recordLoggedInUser } from './lib/rolesStore';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type { AppDataState } from './types';

export default function App() {
  const [data, setData] = useState<AppDataState>(() => loadLocalState());
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminName, setAdminName] = useState('Admin');

  const refresh = useCallback(async () => {
    try {
      const next = await fetchAllData();
      setData(next);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    }
  }, []);

  useEffect(() => {
    incrementSiteVisit();
  }, []);

  useEffect(() => {
    if (session?.user?.email) {
      recordLoggedInUser(
        session.user.email,
        session.user.user_metadata?.full_name || session.user.email.split('@')[0]
      );
    }
  }, [session?.user?.email]);

  useEffect(() => {
    refresh();
  }, [session, refresh]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
    });

    const channel = supabase
      .channel('asm_realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'teams' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'sports' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'admin_notes' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'news' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'knowledge_base' }, refresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'site_settings' }, refresh)
      .subscribe();

    return () => {
      subscription.unsubscribe();
      supabase?.removeChannel(channel);
    };
  }, [refresh]);

  const checkAdmin = useCallback(async (email?: string) => {
    if (!isSupabaseConfigured || !supabase || !email) {
      setIsAdmin(false);
      return;
    }
    const { data: row } = await supabase
      .from('admins')
      .select('email, name')
      .ilike('email', email)
      .maybeSingle();
    if (row) {
      setIsAdmin(true);
      setAdminName(row.name || email.split('@')[0]);
    } else {
      setIsAdmin(false);
    }
  }, []);

  useEffect(() => {
    checkAdmin(session?.user?.email);
  }, [session, checkAdmin]);

  const handleSignOut = async () => {
    sessionStorage.removeItem('asm_preview_admin');
    sessionStorage.removeItem('asm_captain_session_team_id');
    if (isSupabaseConfigured && supabase && session) {
      await supabase.auth.signOut();
      setSession(null);
      setIsAdmin(false);
    }
  };

  const canAccessAdmin = isSupabaseConfigured && Boolean(session && isAdmin);

  return (
    <ErrorBoundary>
      <DialogProvider>
        <StatusBanner />
        <Router>
      <div className="min-h-screen bg-[#f6f4f5] text-slate-900">
        <Navbar isLoggedIn={Boolean(session)} onLogout={handleSignOut} />
        <Routes>
          <Route
            path="/"
            element={
              <>
                <Home photos={data.settings.gallery_photos} news={data.news} />
                <FloatingAI data={data} isAdmin={false} />
              </>
            }
          />
          <Route
            path="/players"
            element={
              <>
                <Players data={data} />
                <FloatingAI data={data} isAdmin={false} />
              </>
            }
          />
          <Route
            path="/achievements"
            element={
              <>
                <Achievements />
                <FloatingAI data={data} isAdmin={false} />
              </>
            }
          />
          <Route
            path="/about"
            element={
              <>
                <About />
                <FloatingAI data={data} isAdmin={false} />
              </>
            }
          />
          <Route
            path="/contact"
            element={
              <>
                <Contact />
                <FloatingAI data={data} isAdmin={false} />
              </>
            }
          />
          <Route
            path="/review"
            element={
              <>
                <ReviewFlipbook />
                <FloatingAI data={data} isAdmin={false} />
              </>
            }
          />
          <Route
            path="/login"
            element={
              <>
                <CaptainPortal data={data} onRefresh={refresh} />
                <FloatingAI data={data} isAdmin={false} />
              </>
            }
          />
          <Route
            path="/captain"
            element={
              <>
                <CaptainPortal data={data} onRefresh={refresh} />
                <FloatingAI data={data} isAdmin={false} />
              </>
            }
          />
          <Route
            path="/admin"
            element={
              canAccessAdmin ? (
                <AdminDashboard
                  data={data}
                  userName={adminName}
                  userEmail={session?.user?.email || ''}
                  onRefresh={refresh}
                  onSignOut={handleSignOut}
                />
              ) : (
                <AdminLogin
                  signedInEmail={session?.user?.email}
                  onClaimedAdmin={async () => {
                    await checkAdmin(session?.user?.email);
                  }}
                />
              )
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>

        <footer className="mt-8 border-t border-slate-100 py-5 text-center text-xs text-slate-400">
          Sri Indu Institute of Engineering &amp; Technology · Annual Sports Meet 2026–2027
        </footer>
      </div>
    </Router>
    </DialogProvider>
    </ErrorBoundary>
  );
}
