import { useState, useEffect, useCallback } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import Navbar from './components/Navbar';
import FloatingAI from './components/FloatingAI';
import Home from './pages/Home';
import Players from './pages/Players';
import Achievements from './pages/Achievements';
import About from './pages/About';
import Contact from './pages/Contact';
import ReviewFlipbook from './components/ReviewFlipbook';
import CaptainPortal from './pages/CaptainPortal';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import { fetchAllData, loadLocalState, setTestingLocalMode } from './lib/store';
import { incrementSiteVisit, recordLoggedInUser } from './lib/rolesStore';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import type { AppDataState } from './types';

export default function App() {
  const [data, setData] = useState<AppDataState>(() => loadLocalState());
  const [session, setSession] = useState<Session | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminName, setAdminName] = useState('Admin');
  const [previewAdmin, setPreviewAdmin] = useState(
    () => sessionStorage.getItem('asm_preview_admin') === '1'
  );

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
    setTestingLocalMode(previewAdmin && !session);
    refresh();
  }, [previewAdmin, session, refresh]);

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
    setPreviewAdmin(false);
    if (isSupabaseConfigured && supabase && session) {
      await supabase.auth.signOut();
      setSession(null);
      setIsAdmin(false);
    }
  };

  const canAccessAdmin = previewAdmin || (isSupabaseConfigured && Boolean(session && isAdmin));

  return (
    <Router>
      <div className="min-h-screen bg-[#f6f4f5] text-slate-900">
        <Navbar />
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
                  userName={isSupabaseConfigured && isAdmin ? adminName : 'Admin'}
                  userEmail={session?.user?.email || 'Testing Admin Mode'}
                  onRefresh={refresh}
                  onSignOut={handleSignOut}
                />
              ) : (
                <AdminLogin
                  signedInEmail={session?.user?.email}
                  onClaimedAdmin={async () => {
                    await checkAdmin(session?.user?.email);
                  }}
                  onPreviewEnter={() => {
                    sessionStorage.setItem('asm_preview_admin', '1');
                    setPreviewAdmin(true);
                  }}
                />
              )
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>

        <footer className="mt-8 border-t border-slate-100 py-5 text-center text-xs text-slate-400">
          Sri Indu Institute of Engineering &amp; Technology · Annual Sports Meet 2026–2027
        </footer>
      </div>
    </Router>
  );
}
