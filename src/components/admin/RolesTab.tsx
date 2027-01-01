import { useState, useEffect } from 'react';
import {
  Users,
  Shield,
  Inbox,
  Plus,
  Edit2,
  Trash2,
  Check,
  X,
  Ban,
  Send,
  Eye,
  RotateCcw,
} from 'lucide-react';
import {
  ALL_PERMISSIONS,
  getTotalSiteVisits,
  loadApplications,
  loadRoles,
  loadTrackedUsers,
  recordLoggedInUser,
  saveRoles,
  saveTrackedUsers,
  submitPlayerApplication,
  syncRolesFromSupabase,
  updateApplicationStatus,
} from '../../lib/rolesStore';
import { processAthletePortrait } from '../../lib/portraitProcessor';
import { makeId } from '../../lib/store';
import AthletePortraitFrame from '../AthletePortraitFrame';
import { useDialog } from '../AppDialog';
import type {
  ApplicationStatus,
  PlayerApplication,
  RoleDefinition,
  TrackedUser,
} from '../../types';

interface RolesTabProps {
  reviewerName: string;
}

type RolesSection = 'users' | 'roles' | 'applications';

export default function RolesTab({ reviewerName }: RolesTabProps) {
  const [section, setSection] = useState<RolesSection>('users');
  const [roles, setRoles] = useState<RoleDefinition[]>(() => loadRoles());
  const [users, setUsers] = useState<TrackedUser[]>(() => loadTrackedUsers());
  const [applications, setApplications] = useState<PlayerApplication[]>(() => loadApplications());
  const [totalVisits] = useState<number>(() => getTotalSiteVisits());
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    void syncRolesFromSupabase()
      .then((res) => {
        setRoles(res.roles);
        setUsers(res.users);
        setApplications(res.applications);
      })
      .catch(() => {});
  }, []);
  const { confirm } = useDialog();

  // Role Editor Modal
  const [editingRole, setEditingRole] = useState<RoleDefinition | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [rolePerms, setRolePerms] = useState<string[]>([]);
  const [showRoleModal, setShowRoleModal] = useState(false);

  // User Role Assignment Modal
  const [assigningUser, setAssigningUser] = useState<TrackedUser | null>(null);
  const [selectedRoleIds, setSelectedRoleIds] = useState<string[]>([]);

  // Add Gmail User manually
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');

  // Application Review Notes map
  const [appNotes, setAppNotes] = useState<Record<string, string>>({});

  // Manual Add Player modal (Admin adds straight to /players as approved)
  const [showAddPlayer, setShowAddPlayer] = useState(false);
  const [playerPhotoLoading, setPlayerPhotoLoading] = useState(false);
  const [playerPhotoStatus, setPlayerPhotoStatus] = useState('');
  const [newPlayer, setNewPlayer] = useState({
    name: '',
    email: '',
    roll_no: '',
    department: 'CSE',
    year: '1st',
    sport_name: 'Cricket',
    phone: '',
    bio: '',
    photo_url: '',
  });

  const handleAdminPlayerPhoto = async (file?: File) => {
    if (!file || !file.type.startsWith('image/')) return;
    setPlayerPhotoLoading(true);
    setPlayerPhotoStatus('Removing background...');
    try {
      const { dataUrl, bgRemoved } = await processAthletePortrait(file, {
        removeBackground: true,
        onProgress: (s) => setPlayerPhotoStatus(s),
      });
      setNewPlayer((prev) => ({ ...prev, photo_url: dataUrl }));
      setPlayerPhotoStatus(bgRemoved ? 'Background removed & framed!' : 'Photo framed.');
    } finally {
      setPlayerPhotoLoading(false);
    }
  };

  const handleSaveAdminPlayer = (e: React.FormEvent) => {
    e.preventDefault();
    const created = submitPlayerApplication({
      ...newPlayer,
      email: newPlayer.email.trim() || `${newPlayer.roll_no.trim().toLowerCase()}@sriindu.edu`,
    });
    const updated = updateApplicationStatus({
      id: created.id,
      status: 'approved',
      adminNote: 'Added directly by Admin',
      reviewerName,
    });
    setApplications(updated);
    setShowAddPlayer(false);
    setPlayerPhotoStatus('');
    setNewPlayer({
      name: '',
      email: '',
      roll_no: '',
      department: 'CSE',
      year: '1st',
      sport_name: 'Cricket',
      phone: '',
      bio: '',
      photo_url: '',
    });
    setMsg(`Added player "${created.name}" — now live on the Players page.`);
  };

  const pendingAppsCount = applications.filter((a) => a.status === 'pending').length;

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleDesc('');
    setRolePerms(['view_dashboard']);
    setShowRoleModal(true);
  };

  const openEditRole = (r: RoleDefinition) => {
    setEditingRole(r);
    setRoleName(r.name);
    setRoleDesc(r.description);
    setRolePerms([...r.permissions]);
    setShowRoleModal(true);
  };

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleName.trim()) return;
    let next: RoleDefinition[];
    if (editingRole) {
      next = roles.map((r) =>
        r.id === editingRole.id
          ? { ...r, name: roleName.trim(), description: roleDesc.trim(), permissions: rolePerms }
          : r
      );
      setMsg(`Updated role "${roleName.trim()}".`);
    } else {
      next = [
        ...roles,
        {
          id: makeId('role'),
          name: roleName.trim(),
          description: roleDesc.trim(),
          permissions: rolePerms,
          is_system: false,
          created_at: new Date().toISOString(),
        },
      ];
      setMsg(`Created new role "${roleName.trim()}".`);
    }
    setRoles(next);
    saveRoles(next);
    setShowRoleModal(false);
  };

  const handleDeleteRole = async (r: RoleDefinition) => {
    if (r.is_system) {
      setMsg('System Super Admin role cannot be deleted.');
      return;
    }
    if (!(await confirm(`Delete role "${r.name}" and revoke it from all users?`, { title: 'Delete Role', confirmLabel: 'Delete', danger: true }))) return;
    const nextRoles = roles.filter((x) => x.id !== r.id);
    const nextUsers = users.map((u) => ({
      ...u,
      roles: u.roles.filter((rid) => rid !== r.id),
    }));
    setRoles(nextRoles);
    saveRoles(nextRoles);
    setUsers(nextUsers);
    saveTrackedUsers(nextUsers);
    setMsg(`Deleted role "${r.name}".`);
  };

  const openAssignRoles = (u: TrackedUser) => {
    setAssigningUser(u);
    setSelectedRoleIds([...u.roles]);
  };

  const handleSaveUserRoles = () => {
    if (!assigningUser) return;
    const next = users.map((u) =>
      u.email === assigningUser.email
        ? { ...u, roles: selectedRoleIds, is_revoked: false }
        : u
    );
    setUsers(next);
    saveTrackedUsers(next);
    setAssigningUser(null);
    setMsg(`Updated roles for ${assigningUser.email}.`);
  };

  const handleToggleRevokeUser = (u: TrackedUser) => {
    const next = users.map((row) =>
      row.email === u.email
        ? { ...row, is_revoked: !row.is_revoked, roles: !row.is_revoked ? [] : row.roles }
        : row
    );
    setUsers(next);
    saveTrackedUsers(next);
    setMsg(
      !u.is_revoked
        ? `Revoked all roles for ${u.email}.`
        : `Restored access for ${u.email}.`
    );
  };

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    const updated = recordLoggedInUser(newEmail, newName);
    setUsers(updated);
    setNewEmail('');
    setNewName('');
    setMsg(`Added ${newEmail.trim().toLowerCase()} to Users & Visitors.`);
  };

  const handleReviewApp = (app: PlayerApplication, status: ApplicationStatus) => {
    const note = appNotes[app.id] ?? app.admin_note ?? '';
    const updated = updateApplicationStatus({
      id: app.id,
      status,
      adminNote: note,
      reviewerName,
    });
    setApplications(updated);
    setMsg(`Marked ${app.name}'s application as "${status.replace('_', ' ')}" and sent notification to ${app.email}.`);
  };

  const filteredUsers = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${u.email} ${u.name}`.toLowerCase().includes(q);
  });

  const roleNameById = (id: string) => roles.find((r) => r.id === id)?.name || id;

  return (
    <div className="space-y-6">
      {/* Top Stats Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="panel flex items-center gap-3.5 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
            <Eye className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-slate-900">{totalVisits}</p>
            <p className="text-[11px] font-medium text-slate-500">Total Site Visits</p>
          </div>
        </div>

        <div className="panel flex items-center gap-3.5 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-slate-900">{users.length}</p>
            <p className="text-[11px] font-medium text-slate-500">Logged-in Accounts</p>
          </div>
        </div>

        <div className="panel flex items-center gap-3.5 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
            <Shield className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-slate-900">{roles.length}</p>
            <p className="text-[11px] font-medium text-slate-500">Active Roles</p>
          </div>
        </div>

        <div className="panel flex items-center gap-3.5 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Inbox className="h-5 w-5" />
          </span>
          <div>
            <p className="text-2xl font-bold text-slate-900">{pendingAppsCount}</p>
            <p className="text-[11px] font-medium text-slate-500">Pending Applications</p>
          </div>
        </div>
      </div>

      {/* Sub-navigation Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'users', label: `Users & Visitors (${users.length})`, Icon: Users },
              { id: 'roles', label: `Manage Roles (${roles.length})`, Icon: Shield },
              { id: 'applications', label: `Applications (${pendingAppsCount} pending)`, Icon: Inbox },
            ] as const
          ).map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSection(id);
                setMsg('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold transition-colors ${
                section === id
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowAddPlayer(true)}
            className="btn-secondary py-1.5 px-3.5 text-xs"
          >
            <Plus className="h-3.5 w-3.5" /> Add Player
          </button>
          {section === 'roles' && (
            <button type="button" onClick={openCreateRole} className="btn-primary py-1.5 px-3.5 text-xs">
              <Plus className="h-3.5 w-3.5" /> Create Role
            </button>
          )}
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800">
          {msg}
        </div>
      )}

      {/* SECTION 1: USERS & VISITORS */}
      {section === 'users' && (
        <div className="space-y-4">
          <form onSubmit={handleAddUser} className="panel flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <div className="flex-1">
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Add / Pre-assign Gmail Account
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="student.or.admin@gmail.com"
                className="input-field text-xs"
                required
              />
            </div>
            <div className="sm:w-56">
              <label className="mb-1 block text-xs font-medium text-slate-700">Display Name</label>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Optional name"
                className="input-field text-xs"
              />
            </div>
            <button type="submit" className="btn-primary py-2 px-4 text-xs">
              <Plus className="h-3.5 w-3.5" /> Add User
            </button>
          </form>

          <div className="flex justify-between gap-3">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Gmail or name..."
              className="input-field max-w-xs text-xs"
            />
          </div>

          <div className="panel overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">User / Gmail</th>
                    <th className="px-4 py-3">Roles</th>
                    <th className="px-4 py-3 text-center">Visits</th>
                    <th className="px-4 py-3">Last Seen</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredUsers.map((u) => (
                    <tr key={u.email} className="hover:bg-slate-50/60">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{u.name}</p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        {u.is_revoked ? (
                          <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[10px] font-semibold text-red-700">
                            Revoked
                          </span>
                        ) : u.roles.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {u.roles.map((rid) => (
                              <span
                                key={rid}
                                className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-800"
                              >
                                {roleNameById(rid)}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-400">Visitor / Player</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-center font-medium text-slate-700">
                        {u.visit_count}
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {new Date(u.last_seen).toLocaleString()}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openAssignRoles(u)}
                            className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:border-slate-900"
                          >
                            Edit Roles
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleRevokeUser(u)}
                            title={u.is_revoked ? 'Restore Access' : 'Revoke All Roles'}
                            className={`rounded-md border p-1.5 ${
                              u.is_revoked
                                ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                : 'border-slate-200 text-slate-500 hover:border-red-300 hover:bg-red-50 hover:text-red-700'
                            }`}
                          >
                            {u.is_revoked ? (
                              <RotateCcw className="h-3.5 w-3.5" />
                            ) : (
                              <Ban className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: MANAGE ROLES (CRUD) */}
      {section === 'roles' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {roles.map((r) => (
            <div key={r.id} className="panel flex flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{r.name}</h3>
                    <p className="mt-0.5 text-xs text-slate-500">{r.description}</p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditRole(r)}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:border-slate-900 hover:text-slate-900"
                      title="Edit role"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    {!r.is_system && (
                      <button
                        type="button"
                        onClick={() => handleDeleteRole(r)}
                        className="rounded-md border border-slate-200 p-1.5 text-slate-400 hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                        title="Delete role"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5">
                  {r.permissions.map((pid) => {
                    const label = ALL_PERMISSIONS.find((p) => p.id === pid)?.label || pid;
                    return (
                      <span
                        key={pid}
                        className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-medium text-slate-700"
                      >
                        {label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <p className="mt-4 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
                Assigned to{' '}
                <strong className="text-slate-900">
                  {users.filter((u) => u.roles.includes(r.id)).length}
                </strong>{' '}
                user(s)
              </p>
            </div>
          ))}
        </div>
      )}

      {/* SECTION 3: APPLICATIONS APPROVAL & NOTIFICATIONS */}
      {section === 'applications' && (
        <div className="space-y-4">
          {applications.map((app) => (
            <div key={app.id} className="panel space-y-4 p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3.5">
                  <AthletePortraitFrame src={app.photo_url} alt={app.name} size="sm" />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-slate-900">{app.name}</h3>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700">
                      {app.sport_name}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold capitalize ${
                        app.status === 'approved'
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : app.status === 'rejected'
                          ? 'border-red-200 bg-red-50 text-red-700'
                          : app.status === 'needs_info'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      {app.status.replace('_', ' ')}
                    </span>
                  </div>
                    <p className="mt-1 text-xs text-slate-500">
                      {app.email} · {app.roll_no} · {app.department} ({app.year} Year)
                      {app.phone ? ` · ${app.phone}` : ''}
                    </p>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400">
                  {new Date(app.created_at).toLocaleString()}
                </span>
              </div>

              {app.bio && (
                <p className="rounded-lg bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
                  {app.bio}
                </p>
              )}

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <input
                  value={appNotes[app.id] ?? app.admin_note ?? ''}
                  onChange={(e) =>
                    setAppNotes((prev) => ({ ...prev, [app.id]: e.target.value }))
                  }
                  placeholder="Write a note or notification message to send to this player..."
                  className="input-field text-xs"
                />
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleReviewApp(app, 'approved')}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Check className="h-3.5 w-3.5" /> Approve
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewApp(app, 'needs_info')}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-400"
                  >
                    <Send className="h-3.5 w-3.5" /> Notify
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReviewApp(app, 'rejected')}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    <X className="h-3.5 w-3.5" /> Reject
                  </button>
                </div>
              </div>

              {app.reviewed_by && (
                <p className="text-[10px] text-slate-400">
                  Last reviewed by {app.reviewed_by}
                  {app.reviewed_at ? ` on ${new Date(app.reviewed_at).toLocaleString()}` : ''}
                </p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Modal: Create / Edit Role */}
      {showRoleModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => setShowRoleModal(false)}
        >
          <form
            onSubmit={handleSaveRole}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900">
                {editingRole ? `Edit Role — ${editingRole.name}` : 'Create New Role'}
              </h3>
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="text-slate-400 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Role Name *</label>
              <input
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
                className="input-field text-xs"
                placeholder="e.g. Applications Reviewer"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">Description</label>
              <input
                value={roleDesc}
                onChange={(e) => setRoleDesc(e.target.value)}
                className="input-field text-xs"
                placeholder="What can this role do?"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-700">Permissions</label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ALL_PERMISSIONS.map((perm) => {
                  const checked = rolePerms.includes(perm.id);
                  return (
                    <label
                      key={perm.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setRolePerms((prev) =>
                            checked ? prev.filter((x) => x !== perm.id) : [...prev, perm.id]
                          )
                        }
                      />
                      {perm.label}
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowRoleModal(false)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary py-1.5 px-4 text-xs">
                Save Role
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal: Assign Roles to User */}
      {assigningUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => setAssigningUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">Edit Roles</h3>
              <p className="text-xs text-slate-500">
                {assigningUser.name} ({assigningUser.email})
              </p>
            </div>

            <div className="space-y-2">
              {roles.map((r) => {
                const checked = selectedRoleIds.includes(r.id);
                return (
                  <label
                    key={r.id}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 text-xs hover:bg-slate-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedRoleIds((prev) =>
                          checked ? prev.filter((x) => x !== r.id) : [...prev, r.id]
                        )
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <p className="font-semibold text-slate-900">{r.name}</p>
                      <p className="text-[11px] text-slate-500">{r.description}</p>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setAssigningUser(null)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveUserRoles}
                className="btn-primary py-1.5 px-4 text-xs"
              >
                Save Roles
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Manual Add Player (Admin adds straight to /players) */}
      {showAddPlayer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-sm"
          onClick={() => setShowAddPlayer(false)}
        >
          <form
            onSubmit={handleSaveAdminPlayer}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-lg space-y-3.5 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Add Player Manually</h3>
                <p className="text-xs text-slate-500">
                  Saved directly to the Players page with AI background removal &amp; framing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddPlayer(false)}
                className="text-slate-400 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row">
              <AthletePortraitFrame src={newPlayer.photo_url || undefined} alt="Preview" size="sm" />
              <div className="space-y-1.5 text-center sm:text-left">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:border-slate-900">
                  {playerPhotoLoading ? 'Processing...' : newPlayer.photo_url ? 'Change Photo' : 'Upload Photo'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={playerPhotoLoading}
                    onChange={(e) => {
                      handleAdminPlayerPhoto(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                </label>
                {playerPhotoStatus && (
                  <p className="text-[11px] text-slate-600">{playerPhotoStatus}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                value={newPlayer.name}
                onChange={(e) => setNewPlayer({ ...newPlayer, name: e.target.value })}
                placeholder="Full Name *"
                className="input-field text-xs"
                required
              />
              <input
                value={newPlayer.roll_no}
                onChange={(e) => setNewPlayer({ ...newPlayer, roll_no: e.target.value })}
                placeholder="Roll Number *"
                className="input-field text-xs uppercase"
                required
              />
              <input
                type="email"
                value={newPlayer.email}
                onChange={(e) => setNewPlayer({ ...newPlayer, email: e.target.value })}
                placeholder="Gmail (optional)"
                className="input-field text-xs"
              />
              <input
                value={newPlayer.phone}
                onChange={(e) =>
                  setNewPlayer({ ...newPlayer, phone: e.target.value.replace(/\D/g, '').slice(0, 10) })
                }
                placeholder="Mobile (optional)"
                className="input-field text-xs"
              />
              <select
                value={newPlayer.department}
                onChange={(e) => setNewPlayer({ ...newPlayer, department: e.target.value })}
                className="input-field text-xs"
              >
                {['CSE', 'ECE', 'EEE', 'MECH', 'AIML', 'DS', 'AI&DS', 'IT', 'Cyber Security'].map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
              <select
                value={newPlayer.year}
                onChange={(e) => setNewPlayer({ ...newPlayer, year: e.target.value })}
                className="input-field text-xs"
              >
                {['1st', '2nd', '3rd', '4th'].map((y) => (
                  <option key={y} value={y}>{y} Year</option>
                ))}
              </select>
            </div>
            <select
              value={newPlayer.sport_name}
              onChange={(e) => setNewPlayer({ ...newPlayer, sport_name: e.target.value })}
              className="input-field text-xs"
            >
              {['Cricket', 'Volleyball', 'Kabaddi', 'Kho-Kho', 'Basketball', 'Throwball', 'Tug of War'].map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <textarea
              rows={2}
              value={newPlayer.bio}
              onChange={(e) => setNewPlayer({ ...newPlayer, bio: e.target.value })}
              placeholder="Short bio / highlights (optional)"
              className="input-field resize-none text-xs"
            />

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => setShowAddPlayer(false)}
                className="btn-secondary py-1.5 px-3 text-xs"
              >
                Cancel
              </button>
              <button type="submit" disabled={playerPhotoLoading} className="btn-primary py-1.5 px-4 text-xs">
                Save Player
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
