import { useState } from 'react';
import { LogOut, Download } from 'lucide-react';
import SportsTab from '../components/admin/SportsTab';
import GalleryTab from '../components/admin/GalleryTab';
import NewsTab from '../components/admin/NewsTab';
import TeamsTab from '../components/admin/TeamsTab';
import FixturesTab from '../components/admin/FixturesTab';
import EvaluationsTab from '../components/admin/EvaluationsTab';
import NotesTab from '../components/admin/NotesTab';
import PlayersTab from '../components/admin/PlayersTab';
import RolesTab from '../components/admin/RolesTab';
import SettingsTab from '../components/admin/SettingsTab';
import FloatingAI from '../components/FloatingAI';
import { buildWorkbookExports, exportStyledExcel } from '../utils/excel';
import { computeStandings } from '../utils/matchmaker';
import type { AppDataState } from '../types';

type AdminTab = 'sports' | 'players' | 'gallery' | 'news' | 'teams' | 'fixtures' | 'scores' | 'notes' | 'roles' | 'settings';

interface AdminDashboardProps {
  data: AppDataState;
  userName: string;
  userEmail: string;
  onRefresh: () => Promise<void>;
  onSignOut: () => void;
}

const TABS: Array<{ id: AdminTab; label: string }> = [
  { id: 'sports', label: 'Sports' },
  { id: 'players', label: 'Players' },
  { id: 'teams', label: 'Teams & Excel' },
  { id: 'fixtures', label: 'Matchmaking' },
  { id: 'scores', label: 'Evaluations' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'news', label: 'News' },
  { id: 'notes', label: 'Notes & AI RAG' },
  { id: 'roles', label: 'Roles' },
  { id: 'settings', label: 'Settings' },
];

export default function AdminDashboard({
  data,
  userName,
  userEmail,
  onRefresh,
  onSignOut,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('sports');

  const handleExportAll = () => {
    const standings = computeStandings(data.sports, data.teams, data.matches);
    const sheets = buildWorkbookExports(data.sports, data.teams, data.players, data.matches, standings);
    exportStyledExcel(sheets, 'Annual_Sports_Meet_2026_27_Report.xlsx');
  };

  return (
    <main className="min-h-[calc(100vh-140px)]">
      {/* Band 1: Soft Blush Admin Header & Segregated Tab Strip */}
      <div className="band-blush border-b border-rose-100/90">
        <div className="mx-auto max-w-6xl px-4 pt-7 pb-0 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-5">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                Welcome, {userName}
              </h1>
              <p className="text-xs text-slate-600">{userEmail}</p>
            </div>

            <div className="flex items-center gap-2">
              <button onClick={handleExportAll} className="btn-secondary py-1.5 px-3.5 text-xs shadow-sm">
                <Download className="h-3.5 w-3.5" /> Export All
              </button>
              <button onClick={onSignOut} className="btn-secondary py-1.5 px-3.5 text-xs shadow-sm">
                <LogOut className="h-3.5 w-3.5" /> Sign Out
              </button>
            </div>
          </div>

          {/* Focused Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 rounded-t-lg border-b-2 px-4 py-2.5 text-sm transition-all ${
                  tab === t.id
                    ? 'border-slate-900 bg-white font-semibold text-slate-900 shadow-sm'
                    : 'border-transparent text-slate-600 hover:bg-white/60 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Band 2: Soft Slate Content Area */}
      <div className="band-slate min-h-[60vh] py-7">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          {tab === 'sports' && <SportsTab data={data} onRefresh={onRefresh} />}
          {tab === 'players' && <PlayersTab data={data} />}
          {tab === 'gallery' && <GalleryTab data={data} onRefresh={onRefresh} />}
          {tab === 'news' && (
            <NewsTab data={data} adminName={userName} adminEmail={userEmail} onRefresh={onRefresh} />
          )}
          {tab === 'teams' && <TeamsTab data={data} onRefresh={onRefresh} />}
          {tab === 'fixtures' && <FixturesTab data={data} onRefresh={onRefresh} />}
          {tab === 'scores' && <EvaluationsTab data={data} onRefresh={onRefresh} />}
          {tab === 'notes' && (
            <NotesTab data={data} adminName={userName} adminEmail={userEmail} onRefresh={onRefresh} />
          )}
          {tab === 'roles' && <RolesTab reviewerName={userName} />}
          {tab === 'settings' && <SettingsTab data={data} onRefresh={onRefresh} />}
        </div>
      </div>

      <FloatingAI
        data={data}
        isAdmin
        adminName={userName}
        adminEmail={userEmail}
        onNavigateTab={setTab}
      />
    </main>
  );
}
