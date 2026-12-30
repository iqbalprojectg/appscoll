import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BellRing,
  FileSpreadsheet,
  History,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  LogOut,
  MailCheck,
  Menu,
  Plus,
  RefreshCw,
  Smartphone,
  Users,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  Bill,
  Invitation,
  ROLE_LABEL,
  UserRole,
  VisitLog,
  VisitMethod,
  VisitOutcome,
  Workspace,
  WorkspaceMember,
} from './types';
import {
  getReadableError,
  googleSignIn,
  initAuth,
  logout,
  reloadCurrentUser,
  resendVerificationEmail,
} from './lib/firebase';
import {
  CreateBillInput,
  acceptInvitation,
  createBill,
  createInvitation,
  createWorkspaceForOwner,
  deleteBill,
  deleteBillsBatch,
  deleteInvitation,
  ensureUserProfile,
  fetchMemberRecord,
  fetchOwnedWorkspaces,
  fetchPendingInvitationsForUser,
  fetchVisitLogs,
  fetchWorkspaceBills,
  fetchWorkspaceById,
  fetchWorkspaceInvitations,
  fetchWorkspaceMembers,
  importBillsBatch,
  recordFieldVisitAndUpdateBill,
  setActiveWorkspace,
  updateBillBySupervisor,
  updateMemberStatusOrRole,
  updateWorkspaceSheetConfig,
} from './lib/store';
import { ParsedBillRow } from './lib/sheets';
import { isBillOverdue, isFieldAppRoute, isReminderOverdue, isReminderToday } from './lib/format';
import { SignedOutScreen } from './components/SignedOutScreen';
import { OnboardingView } from './components/OnboardingView';
import { OverviewView } from './components/OverviewView';
import { BillsTableView } from './components/BillsTableView';
import { RemindersView } from './components/RemindersView';
import { SpreadsheetView } from './components/SpreadsheetView';
import { TeamView } from './components/TeamView';
import { VisitHistoryView } from './components/VisitHistoryView';
import { FieldAppView } from './components/FieldAppView';
import { BillModal } from './components/BillModal';
import { VisitLogModal } from './components/VisitLogModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { PasswordModal } from './components/PasswordModal';

const TAB_TITLE: Record<ActiveTab, string> = {
  ringkasan: 'Ringkasan Penagihan',
  tagihan: 'Daftar Tagihan',
  pengingat: 'Jadwal Pengingat',
  spreadsheet: 'Database Spreadsheet',
  tim: 'Akun Tim & Akses',
  riwayat: 'Riwayat Kunjungan',
};

export default function App() {
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [resolvingWorkspace, setResolvingWorkspace] = useState(false);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [role, setRole] = useState<UserRole>('collection');
  const [pendingInvites, setPendingInvites] = useState<Invitation[]>([]);
  const [onboardingBusy, setOnboardingBusy] = useState(false);
  const [onboardingError, setOnboardingError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>('ringkasan');
  const [appMode, setAppMode] = useState<'dashboard' | 'lapangan'>(() =>
    isFieldAppRoute() ? 'lapangan' : 'dashboard'
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const switchAppMode = useCallback((mode: 'dashboard' | 'lapangan') => {
    setAppMode(mode);
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      if (mode === 'lapangan') {
        url.searchParams.set('app', 'lapangan');
      } else {
        url.searchParams.delete('app');
        url.searchParams.delete('mode');
        if (url.pathname.toLowerCase().startsWith('/lapangan')) {
          url.pathname = '/';
        }
      }
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const [bills, setBills] = useState<Bill[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [visitLogs, setVisitLogs] = useState<VisitLog[]>([]);
  const [dataLoading, setDataLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [billModalOpen, setBillModalOpen] = useState(false);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [visitBill, setVisitBill] = useState<Bill | null>(null);
  const [deletingBill, setDeletingBill] = useState<Bill | null>(null);
  const [deletingBillsBulk, setDeletingBillsBulk] = useState<Bill[] | null>(null);
  const [revokingInvite, setRevokingInvite] = useState<Invitation | null>(null);
  const [passwordModalOpen, setPasswordModalOpen] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const showNotice = useCallback((type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
  }, []);

  const loadWorkspaceData = useCallback(
    async (ws: Workspace, activeRole: UserRole, activeUser: User) => {
      setDataLoading(true);
      try {
        const [billRows, logRows] = await Promise.all([
          fetchWorkspaceBills(ws.id, activeRole, activeUser.email || ''),
          fetchVisitLogs(ws.id, activeRole, activeUser.uid),
        ]);
        setBills(billRows);
        setVisitLogs(logRows);

        if (activeRole === 'atasan') {
          const [memberRows, inviteRows] = await Promise.all([
            fetchWorkspaceMembers(ws.id),
            fetchWorkspaceInvitations(ws.id, activeUser.uid),
          ]);
          setMembers(memberRows);
          setInvitations(inviteRows);
        } else {
          setMembers([]);
          setInvitations([]);
        }
      } catch (err) {
        showNotice('error', getReadableError(err));
      } finally {
        setDataLoading(false);
      }
    },
    [showNotice]
  );

  const resolveUserWorkspace = useCallback(
    async (activeUser: User) => {
      setResolvingWorkspace(true);
      setOnboardingError(null);
      try {
        const profile = await ensureUserProfile(activeUser);
        const email = (activeUser.email || '').toLowerCase();

        // Try previously active workspace first
        if (profile.activeWorkspaceId) {
          try {
            const ws = await fetchWorkspaceById(profile.activeWorkspaceId);
            if (ws) {
              const member = await fetchMemberRecord(ws.id, activeUser.uid);
              if (ws.ownerId === activeUser.uid || (member && member.active)) {
                const resolvedRole: UserRole =
                  ws.ownerId === activeUser.uid ? 'atasan' : member!.role;
                setWorkspace(ws);
                setRole(resolvedRole);
                await loadWorkspaceData(ws, resolvedRole, activeUser);
                return;
              }
            }
          } catch {
            // Fall through to owned workspaces / invitations lookup
          }
        }

        // Check workspaces owned by user
        const owned = await fetchOwnedWorkspaces(activeUser.uid);
        if (owned.length > 0) {
          const ws = owned[0];
          await setActiveWorkspace(activeUser.uid, ws.id);
          setWorkspace(ws);
          setRole('atasan');
          await loadWorkspaceData(ws, 'atasan', activeUser);
          return;
        }

        // Otherwise load pending team invitations for onboarding
        const invites = await fetchPendingInvitationsForUser(email);
        setPendingInvites(invites);
        setWorkspace(null);
      } catch (err) {
        setOnboardingError(getReadableError(err));
      } finally {
        setResolvingWorkspace(false);
      }
    },
    [loadWorkspaceData]
  );

  useEffect(() => {
    const unsubscribe = initAuth(
      (signedInUser, token) => {
        setUser(signedInUser);
        setAccessToken(token);
        setIsCheckingAuth(false);
      },
      (sessionUser) => {
        setUser(sessionUser);
        setAccessToken(null);
        setIsCheckingAuth(false);
      },
      () => {
        setUser(null);
        setAccessToken(null);
        setWorkspace(null);
        setBills([]);
        setMembers([]);
        setInvitations([]);
        setVisitLogs([]);
        setPendingInvites([]);
        setIsCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (user && user.emailVerified && !isCheckingAuth) {
      void resolveUserWorkspace(user);
    }
  }, [user, isCheckingAuth, resolveUserWorkspace]);

  const handleCheckVerified = async () => {
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      const updated = await reloadCurrentUser();
      if (updated && updated.emailVerified) {
        setUser(updated);
        await resolveUserWorkspace(updated);
      } else {
        setVerifyNotice({
          type: 'error',
          text: 'Email belum terverifikasi. Silakan klik tautan verifikasi yang kami kirim ke kotak masuk Anda.',
        });
      }
    } catch (err) {
      setVerifyNotice({ type: 'error', text: getReadableError(err) });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleResendVerification = async () => {
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await resendVerificationEmail();
      setVerifyNotice({
        type: 'success',
        text: 'Email verifikasi berhasil dikirim ulang. Periksa kotak masuk atau folder spam.',
      });
    } catch (err) {
      setVerifyNotice({ type: 'error', text: getReadableError(err) });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      const result = await googleSignIn();
      setAccessToken(result.accessToken);
      setUser(result.user);
    } catch (err) {
      setAuthNotice(getReadableError(err));
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleReconnectGoogle = async (): Promise<string | null> => {
    try {
      const result = await googleSignIn();
      setAccessToken(result.accessToken);
      setUser(result.user);
      showNotice('success', 'Akses Google Sheets berhasil disambungkan kembali.');
      return result.accessToken;
    } catch (err) {
      showNotice('error', getReadableError(err));
      return null;
    }
  };

  const handleLogout = async () => {
    await logout();
    setWorkspace(null);
    setActiveTab('ringkasan');
    setNotice(null);
  };

  const handleCreateWorkspace = async (name: string) => {
    if (!user) return;
    setOnboardingBusy(true);
    setOnboardingError(null);
    try {
      const { workspace: ws } = await createWorkspaceForOwner(user, name);
      setWorkspace(ws);
      setRole('atasan');
      setActiveTab('spreadsheet');
      await loadWorkspaceData(ws, 'atasan', user);
      showNotice('success', `Ruang kerja "${ws.name}" siap digunakan.`);
    } catch (err) {
      setOnboardingError(getReadableError(err));
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleAcceptInvite = async (invite: Invitation) => {
    if (!user) return;
    setOnboardingBusy(true);
    setOnboardingError(null);
    try {
      await acceptInvitation(user, invite);
      const ws = await fetchWorkspaceById(invite.workspaceId);
      if (ws) {
        setWorkspace(ws);
        setRole(invite.role);
        setActiveTab('ringkasan');
        await loadWorkspaceData(ws, invite.role, user);
        showNotice('success', `Berhasil bergabung ke ${ws.name} sebagai ${ROLE_LABEL[invite.role]}.`);
      }
    } catch (err) {
      setOnboardingError(getReadableError(err));
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleRefresh = async () => {
    if (!workspace || !user) return;
    await loadWorkspaceData(workspace, role, user);
  };

  const handleSaveBill = async (input: CreateBillInput, editingId: string | null) => {
    if (!workspace || !user) return;
    setActionBusy(true);
    try {
      if (editingId) {
        await updateBillBySupervisor(workspace.id, editingId, input);
        showNotice('success', `Tagihan ${input.invoiceNo} berhasil diperbarui.`);
      } else {
        await createBill(workspace.id, user.uid, input);
        showNotice('success', `Tagihan ${input.invoiceNo} berhasil ditambahkan.`);
      }
      setBillModalOpen(false);
      setEditingBill(null);
      await loadWorkspaceData(workspace, role, user);
    } catch (err) {
      showNotice('error', getReadableError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmDeleteBill = async () => {
    if (!workspace || !user || !deletingBill) return;
    setActionBusy(true);
    try {
      await deleteBill(workspace.id, deletingBill.id);
      setDeletingBill(null);
      showNotice('success', `Tagihan ${deletingBill.invoiceNo} telah dihapus.`);
      await loadWorkspaceData(workspace, role, user);
    } catch (err) {
      showNotice('error', getReadableError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmBulkDeleteBills = async () => {
    if (!workspace || !user || !deletingBillsBulk || deletingBillsBulk.length === 0) return;
    setActionBusy(true);
    try {
      const deletedCount = await deleteBillsBatch(
        workspace.id,
        deletingBillsBulk.map((b) => b.id)
      );
      setDeletingBillsBulk(null);
      showNotice('success', `${deletedCount} tagihan berhasil dihapus dari daftar penagihan.`);
      await loadWorkspaceData(workspace, role, user);
    } catch (err) {
      showNotice('error', getReadableError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitVisit = async (
    bill: Bill,
    input: {
      outcome: VisitOutcome;
      visitMethod: VisitMethod;
      amountCollected: number;
      promisedDate: string;
      reminderDate: string;
      reminderTime: string;
      reminderNote: string;
      note: string;
      photoDataUrl?: string;
      photoCapturedAt?: string;
      photoLocation?: string;
      photoAddress?: string;
    }
  ) => {
    if (!workspace || !user) return;
    setActionBusy(true);
    try {
      await recordFieldVisitAndUpdateBill(
        workspace.id,
        bill,
        {
          uid: user.uid,
          email: (user.email || '').toLowerCase(),
          displayName: user.displayName || (user.email || '').split('@')[0] || 'Petugas',
        },
        input
      );
      setVisitBill(null);
      showNotice('success', `Hasil penagihan ${bill.invoiceNo} berhasil disimpan.`);
      await loadWorkspaceData(workspace, role, user);
    } catch (err) {
      showNotice('error', getReadableError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveSheetConfig = async (config: {
    spreadsheetId: string;
    spreadsheetTitle: string;
    sheetName: string;
    spreadsheetUrl: string;
    lastSyncedAt: string;
  }) => {
    if (!workspace) return;
    await updateWorkspaceSheetConfig(workspace.id, config);
    setWorkspace((prev) => (prev ? { ...prev, ...config } : prev));
  };

  const handleImportRows = async (rows: ParsedBillRow[], source: 'sheet' | 'upload') => {
    if (!workspace || !user) return { created: 0, updated: 0 };
    const res = await importBillsBatch(workspace.id, user.uid, rows, bills, members, source);
    await loadWorkspaceData(workspace, role, user);
    return res;
  };

  const handleInviteMember = async (input: {
    email: string;
    displayName: string;
    role: UserRole;
    area: string;
    phone: string;
  }) => {
    if (!workspace || !user) return;
    setActionBusy(true);
    try {
      await createInvitation(workspace, user, input);
      showNotice('success', `Undangan untuk ${input.email} berhasil dibuat.`);
      const nextInvites = await fetchWorkspaceInvitations(workspace.id, user.uid);
      setInvitations(nextInvites);
    } catch (err) {
      showNotice('error', getReadableError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmRevokeInvite = async () => {
    if (!workspace || !user || !revokingInvite) return;
    setActionBusy(true);
    try {
      await deleteInvitation(revokingInvite.id);
      setRevokingInvite(null);
      showNotice('success', `Undangan ${revokingInvite.email} dibatalkan.`);
      const nextInvites = await fetchWorkspaceInvitations(workspace.id, user.uid);
      setInvitations(nextInvites);
    } catch (err) {
      showNotice('error', getReadableError(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateMember = async (
    member: WorkspaceMember,
    updates: { role?: UserRole; active?: boolean; area?: string }
  ) => {
    if (!workspace) return;
    setActionBusy(true);
    try {
      await updateMemberStatusOrRole(workspace.id, member.id, updates);
      showNotice('success', `Akses ${member.displayName} berhasil diperbarui.`);
      const nextMembers = await fetchWorkspaceMembers(workspace.id);
      setMembers(nextMembers);
    } catch (err) {
      showNotice('error', getReadableError(err));
    } finally {
      setActionBusy(false);
    }
  };

  // Auth loading state
  if (isCheckingAuth || (user && user.emailVerified && resolvingWorkspace)) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-2 border-slate-300 border-t-teal-700 rounded-full animate-spin" />
          <p className="text-sm text-slate-600">Memuat ruang kerja...</p>
        </div>
      </div>
    );
  }

  // Signed-out state
  if (!user) {
    return (
      <SignedOutScreen
        onSignIn={() => void handleSignIn()}
        isSigningIn={isSigningIn}
        notice={authNotice}
        isFieldMode={appMode === 'lapangan'}
      />
    );
  }

  // Email verification gate for Email/Password sign-ups (required by Firestore security rules)
  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-5">
          <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <MailCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">Verifikasi Email Anda</h1>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Kami telah mengirim tautan verifikasi ke{' '}
              <span className="font-medium text-slate-900">{user.email}</span>. Klik tautan tersebut
              untuk mengaktifkan akses akun Anda.
            </p>
          </div>

          {verifyNotice && (
            <div
              role="status"
              className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${
                verifyNotice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {verifyNotice.text}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={verifyBusy}
              onClick={() => void handleCheckVerified()}
              className="w-full min-h-[44px] px-4 py-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {verifyBusy ? 'Memeriksa...' : 'Saya Sudah Verifikasi'}
            </button>
            <button
              type="button"
              disabled={verifyBusy}
              onClick={() => void handleResendVerification()}
              className="w-full min-h-[44px] px-4 py-2 text-sm font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-50"
            >
              Kirim Ulang Email Verifikasi
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="w-full min-h-[40px] px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Keluar / Ganti Akun
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Onboarding (no workspace yet)
  if (!workspace) {
    return (
      <OnboardingView
        userEmail={(user.email || '').toLowerCase()}
        userName={user.displayName || (user.email || '').split('@')[0] || 'Pengguna'}
        invitations={pendingInvites}
        onAcceptInvite={handleAcceptInvite}
        onCreateWorkspace={handleCreateWorkspace}
        onLogout={() => void handleLogout()}
        busy={onboardingBusy}
        error={onboardingError}
      />
    );
  }

  // Dedicated mobile-first Field Collection Website App
  // Collectors always use this view; supervisors can toggle between Dashboard & Field App
  if (role === 'collection' || appMode === 'lapangan') {
    return (
      <>
        <FieldAppView
          workspace={workspace}
          userEmail={(user.email || '').toLowerCase()}
          userName={user.displayName || (user.email || '').split('@')[0] || 'Petugas'}
          role={role}
          bills={bills}
          visitLogs={visitLogs}
          loading={dataLoading}
          notice={notice}
          onDismissNotice={() => setNotice(null)}
          onRefresh={() => void handleRefresh()}
          onLogVisit={setVisitBill}
          onLogout={() => void handleLogout()}
          onSwitchToDashboard={role === 'atasan' ? () => switchAppMode('dashboard') : undefined}
          onOpenPasswordModal={() => setPasswordModalOpen(true)}
        />

        <VisitLogModal
          bill={visitBill}
          busy={actionBusy}
          onClose={() => setVisitBill(null)}
          onSubmit={handleSubmitVisit}
        />

        <PasswordModal
          open={passwordModalOpen}
          user={user}
          onClose={() => setPasswordModalOpen(false)}
          onNotify={showNotice}
          onUserUpdated={setUser}
        />
      </>
    );
  }

  const urgentReminderCount = bills.filter(
    (b) =>
      b.status !== 'paid' &&
      (isReminderOverdue(b) || isReminderToday(b) || (!b.reminderDate && isBillOverdue(b)))
  ).length;

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
    supervisorOnly?: boolean;
  }[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
    { id: 'tagihan', label: 'Daftar Tagihan', icon: ListChecks, count: bills.length },
    { id: 'pengingat', label: 'Pengingat', icon: BellRing, count: urgentReminderCount },
    { id: 'spreadsheet', label: 'Spreadsheet', icon: FileSpreadsheet, supervisorOnly: true },
    { id: 'tim', label: 'Akun Tim', icon: Users, supervisorOnly: true },
    { id: 'riwayat', label: 'Riwayat', icon: History },
  ];

  const visibleNav = navItems.filter((item) => !item.supervisorOnly || role === 'atasan');

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between gap-2">
        <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap">
          TagihLapang
        </span>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          aria-label="Tutup menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 py-4 border-b border-slate-100">
        <p className="text-xs font-semibold text-slate-900 truncate">{workspace.name}</p>
        <p className="text-xs text-slate-500 mt-0.5 truncate">
          Akun {ROLE_LABEL[role]}
          {workspace.spreadsheetId ? ' · Sheet terhubung' : ''}
        </p>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-teal-50 text-teal-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-teal-700' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span
                  className={`text-xs font-mono tabular-nums ${
                    item.id === 'pengingat' && active === false
                      ? 'text-red-700 font-semibold'
                      : active
                      ? 'text-teal-700'
                      : 'text-slate-400'
                  }`}
                >
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200 space-y-2.5">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-slate-900 truncate">
            {user.displayName || (user.email || '').split('@')[0]}
          </p>
          <p className="text-xs text-slate-500 truncate">{(user.email || '').toLowerCase()}</p>
        </div>
        <button
          type="button"
          onClick={() => switchAppMode('lapangan')}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 rounded-lg transition-colors cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5" />
          <span>Buka Aplikasi Lapangan</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            setPasswordModalOpen(true);
          }}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
        >
          <KeyRound className="w-3.5 h-3.5" />
          <span>Edit / Reset Password</span>
        </button>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Keluar Akun</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-60 shrink-0 bg-white border-r border-slate-200 fixed inset-y-0 left-0 z-20">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 max-w-[85vw] bg-white h-full border-r border-slate-200 z-50">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-60 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-10">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
              {TAB_TITLE[activeTab]}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={dataLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${dataLoading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Muat Ulang</span>
            </button>

            {role === 'atasan' && (
              <button
                type="button"
                onClick={() => {
                  setEditingBill(null);
                  setBillModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Tagihan</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1400px] w-full mx-auto space-y-5">
          {notice && (
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm flex items-center justify-between gap-4 ${
                notice.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              <span>{notice.text}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                className="text-current opacity-70 hover:opacity-100 p-0.5 cursor-pointer"
                aria-label="Tutup pesan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'ringkasan' && (
            <OverviewView
              workspace={workspace}
              role={role}
              bills={bills}
              members={members}
              loading={dataLoading}
              onNavigate={setActiveTab}
              onSelectBillForVisit={setVisitBill}
              onOpenNewBill={() => {
                setEditingBill(null);
                setBillModalOpen(true);
              }}
            />
          )}

          {activeTab === 'tagihan' && (
            <BillsTableView
              role={role}
              bills={bills}
              loading={dataLoading}
              onAddBill={() => {
                setEditingBill(null);
                setBillModalOpen(true);
              }}
              onEditBill={(bill) => {
                setEditingBill(bill);
                setBillModalOpen(true);
              }}
              onDeleteBill={setDeletingBill}
              onBulkDeleteBills={setDeletingBillsBulk}
              onLogVisit={setVisitBill}
            />
          )}

          {activeTab === 'pengingat' && (
            <RemindersView role={role} bills={bills} onLogVisit={setVisitBill} />
          )}

          {activeTab === 'spreadsheet' && role === 'atasan' && (
            <SpreadsheetView
              workspace={workspace}
              bills={bills}
              accessToken={accessToken}
              onReconnectGoogle={handleReconnectGoogle}
              onSaveSheetConfig={handleSaveSheetConfig}
              onImportRows={handleImportRows}
              onNotify={showNotice}
            />
          )}

          {activeTab === 'tim' && role === 'atasan' && (
            <TeamView
              currentUid={user.uid}
              ownerUid={workspace.ownerId}
              members={members}
              invitations={invitations}
              onInvite={handleInviteMember}
              onRevokeInvite={setRevokingInvite}
              onUpdateMember={handleUpdateMember}
              onOpenFieldApp={() => switchAppMode('lapangan')}
              busy={actionBusy}
            />
          )}

          {activeTab === 'riwayat' && (
            <VisitHistoryView logs={visitLogs} loading={dataLoading} />
          )}
        </main>
      </div>

      {/* Modals */}
      <BillModal
        open={billModalOpen}
        editingBill={editingBill}
        members={members}
        invitations={invitations}
        busy={actionBusy}
        onClose={() => {
          setBillModalOpen(false);
          setEditingBill(null);
        }}
        onSave={handleSaveBill}
      />

      <VisitLogModal
        bill={visitBill}
        busy={actionBusy}
        onClose={() => setVisitBill(null)}
        onSubmit={handleSubmitVisit}
      />

      <ConfirmDialog
        open={Boolean(deletingBill)}
        title="Hapus data tagihan?"
        description={
          deletingBill
            ? `Tagihan ${deletingBill.invoiceNo} milik ${deletingBill.customerName} akan dihapus dari daftar penagihan dashboard.`
            : ''
        }
        confirmLabel="Hapus Tagihan"
        danger
        busy={actionBusy}
        onConfirm={() => void handleConfirmDeleteBill()}
        onCancel={() => setDeletingBill(null)}
      />

      <ConfirmDialog
        open={Boolean(deletingBillsBulk && deletingBillsBulk.length > 0)}
        title={
          deletingBillsBulk && deletingBillsBulk.length === bills.length
            ? `Hapus semua (${deletingBillsBulk.length}) tagihan?`
            : `Hapus ${deletingBillsBulk?.length ?? 0} tagihan terpilih?`
        }
        description="Tindakan ini akan menghapus data tagihan secara permanen dari dashboard dan tidak dapat dibatalkan. Riwayat kunjungan yang sudah tercatat tetap tersimpan."
        details={
          deletingBillsBulk
            ? [
                ...deletingBillsBulk
                  .slice(0, 5)
                  .map((b) => `${b.invoiceNo} · ${b.customerName}`),
                ...(deletingBillsBulk.length > 5
                  ? [`...dan ${deletingBillsBulk.length - 5} tagihan lainnya`]
                  : []),
              ]
            : undefined
        }
        confirmLabel={`Hapus ${deletingBillsBulk?.length ?? 0} Tagihan`}
        danger
        busy={actionBusy}
        onConfirm={() => void handleConfirmBulkDeleteBills()}
        onCancel={() => setDeletingBillsBulk(null)}
      />

      <ConfirmDialog
        open={Boolean(revokingInvite)}
        title="Batalkan undangan akun?"
        description={
          revokingInvite
            ? `Email ${revokingInvite.email} tidak lagi dapat bergabung ke ${workspace.name} menggunakan undangan ini.`
            : ''
        }
        confirmLabel="Ya, Batalkan"
        danger
        busy={actionBusy}
        onConfirm={() => void handleConfirmRevokeInvite()}
        onCancel={() => setRevokingInvite(null)}
      />

      <PasswordModal
        open={passwordModalOpen}
        user={user}
        onClose={() => setPasswordModalOpen(false)}
        onNotify={showNotice}
        onUserUpdated={setUser}
      />
    </div>
  );
}
