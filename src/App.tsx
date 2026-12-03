import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Calendar,
  CalendarClock,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  RefreshCw,
  Scale,
  Users,
  X,
  AlertCircle,
} from 'lucide-react';
import { ApiError, apiFetch } from './lib/api';
import {
  BudgetAllocationDTO,
  BudgetContributionDTO,
  canViewStaffLeave,
  DashboardSummaryDTO,
  EventReviewReportDTO,
  ExpenseDTO,
  isBudgetOfficer,
  RegulationDTO,
  SquadEventDTO,
  SquadMemberDTO,
  StaffLogDTO,
} from './shared/types';
import { AuthGate } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { StaffRosterView } from './components/StaffRosterView';
import { StaffLeaveView } from './components/StaffLeaveView';
import { ExpensesView } from './components/ExpensesView';
import { EventsView } from './components/EventsView';
import { RegulationsView } from './components/RegulationsView';

type TabKey = 'dashboard' | 'staff' | 'leave' | 'expenses' | 'events' | 'regulations';

interface AuthenticatedMember {
  id: number;
  name: string;
  rank: string;
  serviceNumber: string;
  designation: string;
  loginId: string;
  email: string | null;
  avatarImage: string | null;
  status: string;
}

const PORTAL_TOKEN_KEY = 'seagull_portal_token';

function readStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(PORTAL_TOKEN_KEY);
  } catch {
    return null;
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [needsCommanderSetup, setNeedsCommanderSetup] = useState(false);
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [currentMember, setCurrentMember] = useState<AuthenticatedMember | null>(
    null
  );

  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [dashboard, setDashboard] = useState<DashboardSummaryDTO | null>(null);
  const [members, setMembers] = useState<SquadMemberDTO[]>([]);
  const [staffLogs, setStaffLogs] = useState<StaffLogDTO[]>([]);
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [budgets, setBudgets] = useState<BudgetAllocationDTO[]>([]);
  const [budgetContributions, setBudgetContributions] = useState<
    BudgetContributionDTO[]
  >([]);
  const [events, setEvents] = useState<SquadEventDTO[]>([]);
  const [allEvents, setAllEvents] = useState<SquadEventDTO[]>([]);
  const [eventReviews, setEventReviews] = useState<EventReviewReportDTO[]>([]);
  const [regulations, setRegulations] = useState<RegulationDTO[]>([]);

  const [loadingData, setLoadingData] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const tokenRef = useRef<string | null>(token);
  tokenRef.current = token;

  const loadBootstrapStatus = useCallback(async () => {
    try {
      const res = await apiFetch<{ needsCommanderSetup: boolean }>(
        '/api/auth/bootstrap-status',
        null
      );
      setNeedsCommanderSetup(res.needsCommanderSetup);
    } catch {
      // Ignore if DB not ready yet
    }
  }, []);

  const clearExpiredSession = useCallback(
    (notice = 'Your session expired or was reset. Please sign in again.') => {
      try {
        window.sessionStorage.removeItem(PORTAL_TOKEN_KEY);
      } catch {
        // Ignore storage errors
      }
      setToken(null);
      setCurrentMember(null);
      setDashboard(null);
      setBannerError(null);
      setActiveTab('dashboard');
      setSessionNotice(notice);
      loadBootstrapStatus();
    },
    [loadBootstrapStatus]
  );

  const loadAllPortalData = useCallback(
    async (activeToken: string, isBackground = false) => {
      if (!activeToken) return;
      if (!isBackground) setLoadingData(true);
      else setRefreshing(true);
      try {
        const sync = await apiFetch<{
          member: AuthenticatedMember;
          dashboard: DashboardSummaryDTO;
          members: SquadMemberDTO[];
          staffLogs: StaffLogDTO[];
          expenses: ExpenseDTO[];
          budgets: BudgetAllocationDTO[];
          budgetContributions?: BudgetContributionDTO[];
          events: SquadEventDTO[];
          allEvents?: SquadEventDTO[];
          eventReviews?: EventReviewReportDTO[];
          regulations?: RegulationDTO[];
        }>('/api/portal/sync', activeToken);

        setCurrentMember(sync.member);
        setDashboard(sync.dashboard);
        setMembers(sync.members);
        setStaffLogs(sync.staffLogs);
        setExpenses(sync.expenses);
        setBudgets(sync.budgets);
        setBudgetContributions(sync.budgetContributions ?? []);
        setEvents(sync.events);
        setAllEvents(sync.allEvents ?? sync.events);
        setEventReviews(sync.eventReviews ?? []);
        setRegulations(sync.regulations ?? []);
        setBannerError(null);
      } catch (err: any) {
        if (err instanceof ApiError && err.status === 401) {
          clearExpiredSession();
          return;
        }
        const isTransientNetwork =
          err instanceof TypeError ||
          (err instanceof Error && /failed to fetch|network/i.test(err.message));
        if (isBackground && isTransientNetwork) {
          console.warn('Background portal sync deferred:', err?.message || err);
        } else {
          console.error('Portal data sync failed:', err);
          setBannerError(err?.message || 'Failed to synchronize squad data.');
        }
      } finally {
        setLoadingData(false);
        setRefreshing(false);
      }
    },
    [clearExpiredSession]
  );

  useEffect(() => {
    loadBootstrapStatus().finally(() => setAuthReady(true));
  }, [loadBootstrapStatus]);

  useEffect(() => {
    if (!token) return;
    loadAllPortalData(token);

    const timer = setInterval(() => {
      const currentToken = tokenRef.current;
      if (currentToken) {
        loadAllPortalData(currentToken, true);
      }
    }, 15000);

    return () => clearInterval(timer);
  }, [token, loadAllPortalData]);

  useEffect(() => {
    if (
      activeTab === 'leave' &&
      currentMember &&
      !canViewStaffLeave(currentMember.designation)
    ) {
      setActiveTab('dashboard');
    }
  }, [activeTab, currentMember]);

  const handleSignOut = () => {
    try {
      window.sessionStorage.removeItem(PORTAL_TOKEN_KEY);
    } catch {
      // Ignore storage errors
    }
    setToken(null);
    setSessionNotice(null);
    setCurrentMember(null);
    setDashboard(null);
    setBannerError(null);
    setActiveTab('dashboard');
    loadBootstrapStatus();
  };

  // Staff mutations
  const handleAddMember = async (payload: {
    name: string;
    rank: string;
    serviceNumber: string;
    designation: string;
    loginId: string;
    password: string;
    email?: string;
    avatarImage?: string | null;
    status?: string;
  }) => {
    await apiFetch('/api/members', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleUpdateMember = async (
    id: number,
    payload: {
      name?: string;
      rank?: string;
      serviceNumber?: string;
      designation?: string;
      loginId?: string;
      email?: string | null;
      avatarImage?: string | null;
      status?: string;
    }
  ) => {
    await apiFetch(`/api/members/${id}`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleResetPassword = async (id: number, password: string) => {
    await apiFetch(`/api/members/${id}/reset-password`, token, {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleDeleteMember = async (id: number) => {
    try {
      await apiFetch(`/api/members/${id}`, token, {
        method: 'DELETE',
      });
      setMembers((prev) => prev.filter((m) => m.id !== id));
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      if (err?.message === 'Member not found') {
        setMembers((prev) => prev.filter((m) => m.id !== id));
        if (token) await loadAllPortalData(token, true);
        return;
      }
      setBannerError(err?.message || 'Failed to remove squad member.');
    }
  };

  // Staff log mutations
  const handleCreateStaffLog = async (payload: {
    memberId: number;
    logType: string;
    title: string;
    details: string;
    logDate: string;
  }) => {
    await apiFetch('/api/staff-logs', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleEditStaffLog = async (
    id: number,
    payload: {
      logType?: string;
      title?: string;
      details?: string;
      logDate?: string;
    }
  ) => {
    await apiFetch(`/api/staff-logs/${id}`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleDeleteStaffLog = async (id: number) => {
    try {
      await apiFetch(`/api/staff-logs/${id}`, token, {
        method: 'DELETE',
      });
      setStaffLogs((prev) => prev.filter((l) => l.id !== id));
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      if (err?.message === 'Staff log not found') {
        setStaffLogs((prev) => prev.filter((l) => l.id !== id));
        if (token) await loadAllPortalData(token, true);
        return;
      }
      setBannerError(err?.message || 'Failed to delete staff log entry.');
    }
  };

  // Expense mutations
  const handleSubmitExpense = async (payload: {
    title: string;
    category: string;
    amountAmount: number;
    expenseDate: string;
    description: string;
    receiptImage?: string | null;
  }) => {
    await apiFetch('/api/expenses', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleEditExpense = async (
    id: number,
    payload: {
      title?: string;
      category?: string;
      amountAmount?: number;
      expenseDate?: string;
      description?: string;
      status?: string;
      reviewNote?: string | null;
      receiptImage?: string | null;
    }
  ) => {
    await apiFetch(`/api/expenses/${id}`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleDeleteExpense = async (id: number) => {
    try {
      await apiFetch(`/api/expenses/${id}`, token, {
        method: 'DELETE',
      });
      setExpenses((prev) => prev.filter((e) => e.id !== id));
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      if (err?.message === 'Expense log not found') {
        setExpenses((prev) => prev.filter((e) => e.id !== id));
        if (token) await loadAllPortalData(token, true);
        return;
      }
      setBannerError(err?.message || 'Failed to delete expense log.');
    }
  };

  const handleReviewExpense = async (
    id: number,
    decision: 'Approved' | 'Rejected',
    reviewNote?: string
  ) => {
    try {
      await apiFetch(`/api/expenses/${id}/review`, token, {
        method: 'PATCH',
        body: JSON.stringify({ decision, reviewNote }),
      });
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      setBannerError(err?.message || 'Failed to review expense.');
      if (token) await loadAllPortalData(token, true);
    }
  };

  const handleUpdateBudget = async (
    category: string,
    payload: {
      threeMonthBudgetMvr?: number;
      monthlyBudgetMvr?: number;
      allTimeBudgetMvr?: number;
    }
  ) => {
    await apiFetch('/api/budgets', token, {
      method: 'PUT',
      body: JSON.stringify({ category, ...payload }),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleUploadBudgetContribution = async (payload: {
    memberId: number;
    category: string;
    amountMvr: number;
    contributionDate: string;
    note: string;
    receiptImage?: string | null;
    addToBudgetTotals: boolean;
  }) => {
    await apiFetch('/api/budget-contributions', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleReviewBudgetContribution = async (
    id: number,
    decision: 'Approved' | 'Rejected',
    reviewNote?: string
  ) => {
    try {
      await apiFetch(`/api/budget-contributions/${id}/review`, token, {
        method: 'PATCH',
        body: JSON.stringify({ decision, reviewNote }),
      });
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      setBannerError(err?.message || 'Failed to review budget contribution.');
      if (token) await loadAllPortalData(token, true);
    }
  };

  const handleDeleteBudgetContribution = async (id: number) => {
    try {
      await apiFetch(`/api/budget-contributions/${id}`, token, {
        method: 'DELETE',
      });
      setBudgetContributions((prev) => prev.filter((c) => c.id !== id));
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      setBannerError(err?.message || 'Failed to delete budget contribution.');
    }
  };

  // Event mutations
  const handleCreateEvent = async (payload: {
    title: string;
    eventDate: string;
    eventTime: string;
    location: string;
    coordinatorId: number | null;
    estimatedBudgetMvr: number;
    description: string;
    priority: string;
  }) => {
    await apiFetch('/api/events', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleEditEvent = async (
    id: number,
    payload: {
      title?: string;
      eventDate?: string;
      eventTime?: string;
      location?: string;
      coordinatorId?: number | null;
      estimatedBudgetMvr?: number;
      description?: string;
      priority?: string;
    }
  ) => {
    await apiFetch(`/api/events/${id}`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleUpdateEventBudget = async (
    id: number,
    estimatedBudgetMvr: number
  ) => {
    await apiFetch(`/api/events/${id}/budget`, token, {
      method: 'PATCH',
      body: JSON.stringify({ estimatedBudgetMvr }),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleDeleteEvent = async (id: number) => {
    try {
      await apiFetch(`/api/events/${id}`, token, {
        method: 'DELETE',
      });
      setEvents((prev) => prev.filter((e) => e.id !== id));
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      if (err?.message === 'Event not found') {
        setEvents((prev) => prev.filter((e) => e.id !== id));
        if (token) await loadAllPortalData(token, true);
        return;
      }
      setBannerError(err?.message || 'Failed to delete event.');
    }
  };

  // After-Review Report mutations
  const handleCreateReview = async (payload: {
    eventId: number | null;
    eventTitle: string;
    eventDate: string;
    location: string;
    reportSummary: string;
    lessonsLearned: string;
    photos: string[];
  }) => {
    await apiFetch('/api/event-reviews', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleEditReview = async (
    id: number,
    payload: {
      eventId?: number | null;
      eventTitle?: string;
      eventDate?: string;
      location?: string;
      reportSummary?: string;
      lessonsLearned?: string;
      photos?: string[];
    }
  ) => {
    await apiFetch(`/api/event-reviews/${id}`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleDeleteReview = async (id: number) => {
    try {
      await apiFetch(`/api/event-reviews/${id}`, token, {
        method: 'DELETE',
      });
      setEventReviews((prev) => prev.filter((r) => r.id !== id));
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      if (err?.message === 'After-review report not found') {
        setEventReviews((prev) => prev.filter((r) => r.id !== id));
        if (token) await loadAllPortalData(token, true);
        return;
      }
      setBannerError(err?.message || 'Failed to delete after-review report.');
    }
  };

  // Regulations mutations
  const handleCreateRegulation = async (payload: {
    title: string;
    category: string;
    referenceCode: string;
    effectiveDate: string;
    summary: string;
    documentName: string | null;
    documentData: string | null;
  }) => {
    await apiFetch('/api/regulations', token, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleEditRegulation = async (
    id: number,
    payload: {
      title?: string;
      category?: string;
      referenceCode?: string;
      effectiveDate?: string;
      summary?: string;
      documentName?: string | null;
      documentData?: string | null;
    }
  ) => {
    await apiFetch(`/api/regulations/${id}`, token, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (token) await loadAllPortalData(token, true);
  };

  const handleDeleteRegulation = async (id: number) => {
    try {
      await apiFetch(`/api/regulations/${id}`, token, {
        method: 'DELETE',
      });
      setRegulations((prev) => prev.filter((r) => r.id !== id));
      if (token) await loadAllPortalData(token, true);
    } catch (err: any) {
      if (err instanceof ApiError && err.status === 401) {
        clearExpiredSession();
        return;
      }
      if (err?.message === 'Regulation not found') {
        setRegulations((prev) => prev.filter((r) => r.id !== id));
        if (token) await loadAllPortalData(token, true);
        return;
      }
      setBannerError(err?.message || 'Failed to delete regulation.');
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen seagull-camo-canvas flex items-center justify-center">
        <div className="text-center space-y-2 seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl px-8 py-6 shadow-sm">
          <div className="w-9 h-9 border-2 border-[#384375] border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-medium text-[#262A34]">Loading SEAGULL Portal...</p>
        </div>
      </div>
    );
  }

  if (!token) {
    return (
      <AuthGate
        needsCommanderSetup={needsCommanderSetup}
        sessionNotice={sessionNotice}
        onClearNotice={() => setSessionNotice(null)}
        onPortalAuthSuccess={(portalToken) => {
          try {
            window.sessionStorage.setItem(PORTAL_TOKEN_KEY, portalToken);
          } catch {
            // Ignore storage errors
          }
          setSessionNotice(null);
          setToken(portalToken);
        }}
      />
    );
  }

  const canAccessStaffLeave = currentMember
    ? canViewStaffLeave(currentMember.designation)
    : false;
  const userIsBudgetOfficer = currentMember
    ? isBudgetOfficer(currentMember.designation)
    : false;

  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    {
      key: 'dashboard',
      label: 'Command Dashboard',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      key: 'staff',
      label: 'Staff Roster',
      icon: <Users className="w-4 h-4" />,
    },
    ...(canAccessStaffLeave
      ? [
          {
            key: 'leave' as TabKey,
            label: 'Staff Leave',
            icon: <CalendarClock className="w-4 h-4" />,
          },
        ]
      : []),
    {
      key: 'expenses',
      label: userIsBudgetOfficer ? 'Expenses & Oversight' : 'Receipts & Amounts',
      icon: <Receipt className="w-4 h-4" />,
    },
    {
      key: 'events',
      label: 'Events & Briefings',
      icon: <Calendar className="w-4 h-4" />,
    },
    {
      key: 'regulations',
      label: 'Regulations',
      icon: <Scale className="w-4 h-4" />,
    },
  ];

  const activeTitle =
    navItems.find((n) => n.key === activeTab)?.label ?? 'Command Dashboard';

  return (
    <div className="min-h-screen seagull-camo-canvas text-[#1A1F2E] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 relative bg-[#1D2230] text-white shrink-0 border-r border-[#384375] overflow-hidden">
        <img
          src="/assets/aistudio/IMG-20261003-WA0036_a5bd9d87.jpg"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#1A1F2E]/88 via-[#262E4D]/75 to-[#161923]/92 pointer-events-none" />

        <div className="relative z-10 px-6 py-5 border-b border-white/15 flex items-center gap-3">
          <img
            src="/src/assets/images/seagull_crest_emblem_1796138590465.jpg"
            alt="SEAGULL Emblem"
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg object-cover bg-white p-0.5 shrink-0"
          />
          <span className="text-xl font-bold tracking-tight font-display whitespace-nowrap">
            SEAGULL
          </span>
        </div>

        <nav className="relative z-10 flex-1 px-3 py-5 space-y-1">
          {navItems.map((item) => {
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#4E5DA8] text-white shadow-sm border border-[#DCE4F4]/35'
                    : 'text-[#DCE4F4]/90 hover:bg-white/12 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {currentMember && (
          <div className="relative z-10 p-4 border-t border-white/15 space-y-3 bg-[#171B26]/75">
            <div className="flex items-center gap-2.5">
              {currentMember.avatarImage && (
                <img
                  src={currentMember.avatarImage}
                  alt={currentMember.name}
                  className="w-9 h-9 rounded-lg object-cover border border-white/25 shrink-0"
                />
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {currentMember.rank} {currentMember.name}
                </p>
                <p className="text-xs text-[#DCE4F4] truncate mt-0.5">
                  {currentMember.designation} ·{' '}
                  <span className="font-mono">{currentMember.serviceNumber}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full px-3 py-2 text-xs font-medium text-[#DCE4F4] bg-white/10 hover:bg-white/18 rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#171B26]/65"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-[#1D2230] text-white flex flex-col h-full z-10 overflow-hidden">
            <img
              src="/assets/aistudio/IMG-20261003-WA0036_a5bd9d87.jpg"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 w-full h-full object-cover opacity-55 pointer-events-none"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#1A1F2E]/88 via-[#262E4D]/75 to-[#161923]/92 pointer-events-none" />
            <div className="relative z-10 px-5 py-4 border-b border-white/15 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/src/assets/images/seagull_crest_emblem_1796138590465.jpg"
                  alt="SEAGULL Emblem"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-lg object-cover bg-white p-0.5"
                />
                <span className="text-lg font-bold font-display">SEAGULL</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="p-1 text-[#DCE4F4] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="relative z-10 flex-1 px-3 py-4 space-y-1">
              {navItems.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.key);
                    setMobileNavOpen(false);
                  }}
                  className={`w-full px-3 py-2.5 rounded-lg text-sm font-medium flex items-center gap-3 cursor-pointer ${
                    activeTab === item.key
                      ? 'bg-[#4E5DA8] text-white'
                      : 'text-[#DCE4F4]/85 hover:bg-white/10'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            {currentMember && (
              <div className="relative z-10 p-4 border-t border-white/15 space-y-2.5 bg-[#171B26]/75">
                <p className="text-xs font-semibold text-white">
                  {currentMember.rank} {currentMember.name}
                </p>
                <p className="text-[11px] text-[#DCE4F4]">
                  {currentMember.designation} · {currentMember.serviceNumber}
                </p>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full py-2 text-xs font-medium text-[#DCE4F4] bg-white/10 rounded-lg flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract */}
        <header className="seagull-camo-surface border-b border-[#5D6BB4]/35 px-5 lg:px-8 py-4 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 text-[#262A34] hover:bg-white/75 rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span className="font-semibold text-[#384375]">SEAGULL</span>
                <span aria-hidden="true">/</span>
                <span className="truncate">{activeTitle}</span>
              </div>
              <h1 className="text-lg font-semibold text-[#262A34] truncate">
                {activeTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {dashboard?.syncedAt && (
              <span className="hidden sm:inline text-xs text-slate-600 font-mono tabular-nums">
                Synced {new Date(dashboard.syncedAt).toLocaleTimeString()}
              </span>
            )}
            <button
              type="button"
              onClick={() => token && loadAllPortalData(token, true)}
              disabled={refreshing}
              className="px-3.5 py-2 text-xs font-medium text-[#384375] bg-white/95 border border-[#5D6BB4]/35 hover:bg-white rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
              <span>Refresh Live</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-5 lg:p-8 max-w-[1440px] w-full mx-auto">
          {bannerError && (
            <div className="mb-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{bannerError}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                className="text-red-500 hover:text-red-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {loadingData && !dashboard ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((k) => (
                  <div
                    key={k}
                    className="h-28 seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-96 seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'dashboard' && dashboard && currentMember && (
                <DashboardView
                  summary={dashboard}
                  expenses={expenses}
                  budgets={budgets}
                  budgetContributions={budgetContributions}
                  events={events}
                  members={members}
                  staffLogs={staffLogs}
                  eventReviews={eventReviews}
                  regulations={regulations}
                  currentMemberId={currentMember.id}
                  currentDesignation={currentMember.designation}
                  onReviewExpense={handleReviewExpense}
                  onUpdateBudget={handleUpdateBudget}
                  onUploadContribution={handleUploadBudgetContribution}
                  onReviewContribution={handleReviewBudgetContribution}
                  onDeleteContribution={handleDeleteBudgetContribution}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'staff' && currentMember && (
                <StaffRosterView
                  members={members}
                  staffLogs={staffLogs}
                  expenses={expenses}
                  currentMemberId={currentMember.id}
                  currentDesignation={currentMember.designation}
                  onAddMember={handleAddMember}
                  onUpdateMember={handleUpdateMember}
                  onResetPassword={handleResetPassword}
                  onDeleteMember={handleDeleteMember}
                  onCreateStaffLog={handleCreateStaffLog}
                  onEditStaffLog={handleEditStaffLog}
                  onDeleteStaffLog={handleDeleteStaffLog}
                />
              )}

              {activeTab === 'leave' && currentMember && canAccessStaffLeave && (
                <StaffLeaveView
                  members={members}
                  staffLogs={staffLogs}
                  currentDesignation={currentMember.designation}
                  onUpdateMemberStatus={(memberId, status) =>
                    handleUpdateMember(memberId, { status })
                  }
                  onCreateStaffLog={handleCreateStaffLog}
                />
              )}

              {activeTab === 'expenses' && currentMember && (
                <ExpensesView
                  expenses={expenses}
                  budgets={budgets}
                  budgetContributions={budgetContributions}
                  members={members}
                  summary={dashboard}
                  currentMemberId={currentMember.id}
                  currentDesignation={currentMember.designation}
                  onSubmitExpense={handleSubmitExpense}
                  onEditExpense={handleEditExpense}
                  onDeleteExpense={handleDeleteExpense}
                  onReviewExpense={handleReviewExpense}
                  onUpdateBudget={handleUpdateBudget}
                  onUploadContribution={handleUploadBudgetContribution}
                  onReviewContribution={handleReviewBudgetContribution}
                  onDeleteContribution={handleDeleteBudgetContribution}
                />
              )}

              {activeTab === 'events' && currentMember && (
                <EventsView
                  token={token}
                  events={events}
                  allEvents={allEvents}
                  eventReviews={eventReviews}
                  members={members}
                  currentDesignation={currentMember.designation}
                  onCreateEvent={handleCreateEvent}
                  onEditEvent={handleEditEvent}
                  onUpdateEventBudget={handleUpdateEventBudget}
                  onDeleteEvent={handleDeleteEvent}
                  onCreateReview={handleCreateReview}
                  onEditReview={handleEditReview}
                  onDeleteReview={handleDeleteReview}
                />
              )}

              {activeTab === 'regulations' && currentMember && (
                <RegulationsView
                  regulations={regulations}
                  currentDesignation={currentMember.designation}
                  onCreateRegulation={handleCreateRegulation}
                  onEditRegulation={handleEditRegulation}
                  onDeleteRegulation={handleDeleteRegulation}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
