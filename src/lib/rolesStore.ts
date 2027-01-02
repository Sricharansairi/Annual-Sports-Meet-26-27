import { makeId } from './store';
import { isSupabaseConfigured, supabase } from './supabase';
import type {
  AppNotification,
  ApplicationStatus,
  PlayerApplication,
  RoleDefinition,
  TrackedUser,
} from '../types';

const ROLES_KEY = 'asm_2026_27_roles_v1';
const USERS_KEY = 'asm_2026_27_tracked_users_v1';
const APPS_KEY = 'asm_2026_27_applications_v1';
const NOTIFS_KEY = 'asm_2026_27_notifications_v1';
const VISITS_KEY = 'asm_2026_27_total_visits_v1';

export const ALL_PERMISSIONS: Array<{ id: string; label: string }> = [
  { id: 'view_dashboard', label: 'View Admin Dashboard' },
  { id: 'review_applications', label: 'Applications (Approve / Notify Players)' },
  { id: 'manage_sports', label: 'Manage Sports & Forms' },
  { id: 'manage_teams', label: 'Manage Teams & Excel' },
  { id: 'manage_matches', label: 'Manage Matchmaking' },
  { id: 'manage_evaluations', label: 'Evaluations & Leaderboard' },
  { id: 'manage_news_gallery', label: 'News & Gallery' },
  { id: 'manage_roles', label: 'Manage Roles & Access' },
];

const DEFAULT_ROLES: RoleDefinition[] = [
  {
    id: 'role-super-admin',
    name: 'Super Admin',
    description: 'Full access across the entire sports meet portal.',
    permissions: ALL_PERMISSIONS.map((p) => p.id),
    is_system: true,
    created_at: new Date().toISOString(),
  },
  {
    id: 'role-applications',
    name: 'Applications',
    description: 'Reviews new player sport applications, approves/rejects, and sends notifications.',
    permissions: ['view_dashboard', 'review_applications'],
    is_system: false,
    created_at: new Date().toISOString(),
  },
  {
    id: 'role-coordinator',
    name: 'Sport Coordinator',
    description: 'Manages sports, teams, matchmaking brackets, and evaluations.',
    permissions: [
      'view_dashboard',
      'manage_sports',
      'manage_teams',
      'manage_matches',
      'manage_evaluations',
    ],
    is_system: false,
    created_at: new Date().toISOString(),
  },
  {
    id: 'role-viewer',
    name: 'Viewer',
    description: 'Read-only visibility into the admin dashboard.',
    permissions: ['view_dashboard'],
    is_system: false,
    created_at: new Date().toISOString(),
  },
];

const SEED_USERS: TrackedUser[] = [
  {
    email: 'admin@sriindu.edu',
    name: 'Event Admin',
    roles: ['role-super-admin'],
    visit_count: 14,
    first_seen: new Date(Date.now() - 86400000 * 5).toISOString(),
    last_seen: new Date().toISOString(),
  },
];

const SEED_APPS: PlayerApplication[] = [
  {
    id: 'app-demo-1',
    name: 'K. Vignesh',
    email: 'vignesh.cse@gmail.com',
    roll_no: '24X31A0519',
    department: 'CSE',
    year: '2nd',
    sport_name: 'Cricket',
    phone: '9876543210',
    bio: 'Right-arm fast bowler and middle-order batter. Represented school district team.',
    status: 'pending',
    created_at: new Date(Date.now() - 3600000 * 4).toISOString(),
  },
  {
    id: 'app-demo-2',
    name: 'M. Keerthana',
    email: 'keerthana.ece@gmail.com',
    roll_no: '25X31A0442',
    department: 'ECE',
    year: '1st',
    sport_name: 'Throwball',
    phone: '9123456789',
    bio: 'Played state-level inter-school throwball tournaments.',
    status: 'pending',
    created_at: new Date(Date.now() - 3600000 * 9).toISOString(),
  },
];

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore quota errors
  }
}

export function incrementSiteVisit(): number {
  const current = Number(localStorage.getItem(VISITS_KEY) || '128');
  const next = current + 1;
  try {
    localStorage.setItem(VISITS_KEY, String(next));
  } catch {
    // ignore
  }
  return next;
}

export function getTotalSiteVisits(): number {
  return Number(localStorage.getItem(VISITS_KEY) || '128');
}

export function loadRoles(): RoleDefinition[] {
  const list = safeRead<RoleDefinition[]>(ROLES_KEY, []);
  if (list.length === 0) {
    safeWrite(ROLES_KEY, DEFAULT_ROLES);
    return DEFAULT_ROLES;
  }
  return list;
}

export function saveRoles(roles: RoleDefinition[]): void {
  safeWrite(ROLES_KEY, roles);
  if (isSupabaseConfigured && supabase) {
    void Promise.resolve(
      supabase.from('roles').upsert(
        roles.map((r) => ({
          id: r.id,
          name: r.name,
          description: r.description,
          permissions: r.permissions,
          is_system: Boolean(r.is_system),
        }))
      )
    ).catch(() => {});
  }
}

export async function syncRolesFromSupabase(): Promise<{
  roles: RoleDefinition[];
  users: TrackedUser[];
  applications: PlayerApplication[];
}> {
  if (!isSupabaseConfigured || !supabase) {
    return {
      roles: loadRoles(),
      users: loadTrackedUsers(),
      applications: loadApplications(),
    };
  }
  const [rolesRes, usersRes, appsRes, adminsRes] = await Promise.all([
    supabase.from('roles').select('*').order('created_at'),
    supabase.from('tracked_users').select('*').order('last_seen', { ascending: false }),
    supabase.from('player_applications').select('*').order('created_at', { ascending: false }),
    supabase.from('admins').select('email, name, role, created_at'),
  ]);

  const roles = !rolesRes.error && rolesRes.data && rolesRes.data.length > 0
    ? (rolesRes.data as RoleDefinition[])
    : loadRoles();
  const baseUsers: TrackedUser[] =
    !usersRes.error && Array.isArray(usersRes.data)
      ? (usersRes.data as TrackedUser[])
      : loadTrackedUsers();

  // Merge every real verified admin from public.admins so newly authorized admins always appear!
  const userByEmail = new Map<string, TrackedUser>();
  for (const u of baseUsers) {
    userByEmail.set(u.email.toLowerCase(), { ...u });
  }
  if (!adminsRes.error && Array.isArray(adminsRes.data)) {
    for (const a of adminsRes.data as Array<{ email: string; name?: string; role?: string; created_at?: string }>) {
      const em = (a.email || '').trim().toLowerCase();
      if (!em) continue;
      const existing = userByEmail.get(em);
      if (existing) {
        if ((!existing.name || existing.name === em.split('@')[0]) && a.name) {
          existing.name = a.name;
        }
        if (existing.roles.length === 0) {
          existing.roles = a.role === 'super_admin' ? ['role-super-admin'] : ['role-coordinator'];
        }
      } else {
        userByEmail.set(em, {
          email: em,
          name: a.name || em.split('@')[0],
          roles: a.role === 'super_admin' ? ['role-super-admin'] : ['role-coordinator'],
          visit_count: 1,
          first_seen: a.created_at || new Date().toISOString(),
          last_seen: a.created_at || new Date().toISOString(),
        });
      }
    }
  }

  const users = Array.from(userByEmail.values()).sort(
    (a, b) => new Date(b.last_seen).getTime() - new Date(a.last_seen).getTime()
  );
  const applications = !appsRes.error && appsRes.data
    ? (appsRes.data as PlayerApplication[])
    : loadApplications();

  safeWrite(ROLES_KEY, roles);
  safeWrite(USERS_KEY, users);
  safeWrite(APPS_KEY, applications);
  return { roles, users, applications };
}

export function loadTrackedUsers(): TrackedUser[] {
  const list = safeRead<TrackedUser[]>(USERS_KEY, []);
  if (list.length === 0) {
    safeWrite(USERS_KEY, SEED_USERS);
    return SEED_USERS;
  }
  return list;
}

export function recordLoggedInUser(email: string, name?: string): TrackedUser[] {
  const clean = email.trim().toLowerCase();
  if (!clean) return loadTrackedUsers();
  const list = loadTrackedUsers();
  const existing = list.find((u) => u.email.toLowerCase() === clean);
  const now = new Date().toISOString();
  let record: TrackedUser;
  if (existing) {
    existing.visit_count += 1;
    existing.last_seen = now;
    if (name?.trim()) existing.name = name.trim();
    record = existing;
  } else {
    record = {
      email: clean,
      name: name?.trim() || clean.split('@')[0],
      roles: [],
      visit_count: 1,
      first_seen: now,
      last_seen: now,
    };
    list.unshift(record);
  }
  safeWrite(USERS_KEY, list);
  if (isSupabaseConfigured && supabase) {
    void Promise.resolve(supabase.from('tracked_users').upsert(record)).catch(() => {});
  }
  return list;
}

export function saveTrackedUsers(users: TrackedUser[]): void {
  safeWrite(USERS_KEY, users);
  if (isSupabaseConfigured && supabase) {
    void Promise.resolve(supabase.from('tracked_users').upsert(users)).catch(() => {});
  }
}

export function loadApplications(): PlayerApplication[] {
  const list = safeRead<PlayerApplication[]>(APPS_KEY, []);
  if (list.length === 0) {
    safeWrite(APPS_KEY, SEED_APPS);
    return SEED_APPS;
  }
  return list;
}

export function submitPlayerApplication(
  input: Omit<PlayerApplication, 'id' | 'status' | 'created_at'>
): PlayerApplication {
  const list = loadApplications();
  const created: PlayerApplication = {
    ...input,
    id: makeId('app'),
    status: 'pending',
    created_at: new Date().toISOString(),
  };
  const next = [created, ...list];
  safeWrite(APPS_KEY, next);
  if (isSupabaseConfigured && supabase) {
    void Promise.resolve(supabase.from('player_applications').insert(created)).catch(() => {});
  }
  return created;
}

export function updateApplicationStatus(params: {
  id: string;
  status: ApplicationStatus;
  adminNote: string;
  reviewerName: string;
}): PlayerApplication[] {
  const list = loadApplications();
  let target: PlayerApplication | undefined;
  const next = list.map((a) => {
    if (a.id !== params.id) return a;
    target = {
      ...a,
      status: params.status,
      admin_note: params.adminNote.trim(),
      reviewed_by: params.reviewerName,
      reviewed_at: new Date().toISOString(),
    };
    return target;
  });
  safeWrite(APPS_KEY, next);

  // Send notification to applicant's Gmail inbox in-app
  if (target) {
    if (isSupabaseConfigured && supabase) {
      void Promise.resolve(
        supabase
          .from('player_applications')
          .update({
            status: target.status,
            admin_note: target.admin_note,
            reviewed_by: target.reviewed_by,
            reviewed_at: target.reviewed_at,
          })
          .eq('id', target.id)
      ).catch(() => {});
    }
    addNotification({
      recipient_email: target.email,
      title: `Application ${params.status.replace('_', ' ')} — ${target.sport_name}`,
      message:
        params.adminNote.trim() ||
        `Your application for ${target.sport_name} has been marked as ${params.status.replace('_', ' ')}.`,
      sender_name: params.reviewerName,
    });
  }
  return next;
}

export function loadNotifications(recipientEmail?: string): AppNotification[] {
  const all = safeRead<AppNotification[]>(NOTIFS_KEY, []);
  if (!recipientEmail) return all;
  const clean = recipientEmail.trim().toLowerCase();
  return all.filter((n) => n.recipient_email.toLowerCase() === clean);
}

export function addNotification(input: {
  recipient_email: string;
  title: string;
  message: string;
  sender_name: string;
}): AppNotification {
  const all = loadNotifications();
  const created: AppNotification = {
    id: makeId('notif'),
    recipient_email: input.recipient_email.trim().toLowerCase(),
    title: input.title.trim(),
    message: input.message.trim(),
    sender_name: input.sender_name,
    is_read: false,
    created_at: new Date().toISOString(),
  };
  safeWrite(NOTIFS_KEY, [created, ...all]);
  if (isSupabaseConfigured && supabase) {
    void Promise.resolve(supabase.from('notifications').insert(created)).catch(() => {});
  }
  return created;
}
