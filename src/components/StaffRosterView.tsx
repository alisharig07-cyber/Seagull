import React, { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  ChevronRight,
  ClipboardList,
  FileText,
  KeyRound,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  canManageStaff,
  canViewStaffLeave,
  canViewStaffLogs,
  DESIGNATIONS,
  ExpenseDTO,
  isBudgetOfficer,
  SquadMemberDTO,
  STAFF_LOG_TYPES,
  StaffLogDTO,
} from '../shared/types';
import { compressImageFile, formatCurrency } from '../lib/api';
import {
  exportAllStaffAndLogsPdf,
  exportStaffMemberDetailPdf,
} from '../lib/pdfExport';

interface StaffRosterViewProps {
  members: SquadMemberDTO[];
  staffLogs: StaffLogDTO[];
  expenses: ExpenseDTO[];
  currentMemberId: number;
  currentDesignation: string;
  onAddMember: (payload: {
    name: string;
    rank: string;
    serviceNumber: string;
    designation: string;
    loginId: string;
    password: string;
    email?: string;
    avatarImage?: string | null;
    status?: string;
  }) => Promise<void>;
  onUpdateMember: (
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
  ) => Promise<void>;
  onResetPassword: (id: number, password: string) => Promise<void>;
  onDeleteMember: (id: number) => Promise<void>;
  onCreateStaffLog: (payload: {
    memberId: number;
    logType: string;
    title: string;
    details: string;
    logDate: string;
  }) => Promise<void>;
  onEditStaffLog: (
    id: number,
    payload: {
      logType?: string;
      title?: string;
      details?: string;
      logDate?: string;
    }
  ) => Promise<void>;
  onDeleteStaffLog: (id: number) => Promise<void>;
}

export const StaffRosterView: React.FC<StaffRosterViewProps> = ({
  members,
  staffLogs,
  expenses,
  currentMemberId,
  currentDesignation,
  onAddMember,
  onUpdateMember,
  onResetPassword,
  onDeleteMember,
  onCreateStaffLog,
  onEditStaffLog,
  onDeleteStaffLog,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [designationFilter, setDesignationFilter] = useState<string>('All');
  const [showAddModal, setShowAddModal] = useState(false);

  // Selected staff member dossier modal
  const [selectedMemberId, setSelectedMemberId] = useState<number | null>(null);
  const [detailTab, setDetailTab] = useState<'logs' | 'expenses'>('logs');

  // Add Member form state
  const [name, setName] = useState('');
  const [rank, setRank] = useState('');
  const [serviceNumber, setServiceNumber] = useState('');
  const [designation, setDesignation] = useState<string>('Member');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [avatarImage, setAvatarImage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Edit Member modal state
  const [editTarget, setEditTarget] = useState<SquadMemberDTO | null>(null);
  const [editName, setEditName] = useState('');
  const [editRank, setEditRank] = useState('');
  const [editServiceNum, setEditServiceNum] = useState('');
  const [editDesignation, setEditDesignation] = useState('Member');
  const [editLoginId, setEditLoginId] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAvatar, setEditAvatar] = useState<string | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  // Password reset modal state
  const [resetTarget, setResetTarget] = useState<SquadMemberDTO | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [resetMsg, setResetMsg] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Add / Edit Staff Log modal state
  const todayStr = new Date().toISOString().slice(0, 10);
  const [showLogModal, setShowLogModal] = useState(false);
  const [editingLog, setEditingLog] = useState<StaffLogDTO | null>(null);
  const [logMemberId, setLogMemberId] = useState<number>(0);
  const [logType, setLogType] = useState<string>(STAFF_LOG_TYPES[0]);
  const [logDate, setLogDate] = useState(todayStr);
  const [logTitle, setLogTitle] = useState('');
  const [logDetails, setLogDetails] = useState('');
  const [logError, setLogError] = useState<string | null>(null);
  const [deletingLogId, setDeletingLogId] = useState<number | null>(null);

  // Commander, Deputy Commander, and Team Leader can manage staff, leave statuses, & view/edit staff logs
  const canEditStaff = canManageStaff(currentDesignation);
  const canSeeStaffLogs = canViewStaffLogs(currentDesignation);
  const canSeeLeave = canViewStaffLeave(currentDesignation);
  const userIsBudgetOfficer = isBudgetOfficer(currentDesignation);

  const selectedMember =
    selectedMemberId !== null
      ? members.find((m) => m.id === selectedMemberId) ?? null
      : null;

  const filteredMembers = members.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.rank.toLowerCase().includes(q) ||
      m.serviceNumber.toLowerCase().includes(q);
    const matchesRole =
      designationFilter === 'All' || m.designation === designationFilter;
    return matchesSearch && matchesRole;
  });

  const handleAvatarUpload = async (
    file: File | undefined,
    setter: (val: string | null) => void,
    errorSetter: (err: string | null) => void
  ) => {
    if (!file) return;
    errorSetter(null);
    try {
      const compressed = await compressImageFile(file, 512, 0.82);
      setter(compressed);
    } catch (err: any) {
      errorSetter(err.message || 'Failed to load image.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await onAddMember({
        name,
        rank,
        serviceNumber,
        designation,
        loginId,
        password,
        email: email.trim() || undefined,
        avatarImage,
      });
      setName('');
      setRank('');
      setServiceNumber('');
      setDesignation('Member');
      setLoginId('');
      setPassword('');
      setEmail('');
      setAvatarImage(null);
      setShowAddModal(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to add squad member');
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (member: SquadMemberDTO) => {
    setEditTarget(member);
    setEditName(member.name);
    setEditRank(member.rank);
    setEditServiceNum(member.serviceNumber);
    setEditDesignation(member.designation);
    setEditLoginId(member.loginId);
    setEditEmail(member.email || '');
    setEditAvatar(member.avatarImage);
    setEditError(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setEditError(null);
    setSubmitting(true);
    try {
      await onUpdateMember(editTarget.id, {
        name: editName,
        rank: editRank,
        serviceNumber: editServiceNum,
        designation: editDesignation,
        loginId: editLoginId,
        email: editEmail.trim() || null,
        avatarImage: editAvatar,
      });
      setEditTarget(null);
    } catch (err: any) {
      setEditError(err.message || 'Failed to update member.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClick = async (id: number) => {
    if (deletingId !== null) return;
    setDeletingId(id);
    try {
      await onDeleteMember(id);
      if (selectedMemberId === id) {
        setSelectedMemberId(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetMsg(null);
    setSubmitting(true);
    try {
      await onResetPassword(resetTarget.id, newPassword);
      setNewPassword('');
      setResetTarget(null);
    } catch (err: any) {
      setResetMsg(err.message || 'Failed to update password');
    } finally {
      setSubmitting(false);
    }
  };

  const openAddStaffLogModal = (targetMemberId?: number) => {
    const defaultId = targetMemberId ?? members[0]?.id ?? 0;
    setEditingLog(null);
    setLogMemberId(defaultId);
    setLogType(STAFF_LOG_TYPES[0]);
    setLogDate(todayStr);
    setLogTitle('');
    setLogDetails('');
    setLogError(null);
    setShowLogModal(true);
  };

  const openEditStaffLogModal = (log: StaffLogDTO) => {
    setEditingLog(log);
    setLogMemberId(log.memberId);
    setLogType(log.logType);
    setLogDate(log.logDate);
    setLogTitle(log.title);
    setLogDetails(log.details);
    setLogError(null);
    setShowLogModal(true);
  };

  const handleStaffLogSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLogError(null);
    setSubmitting(true);
    try {
      if (editingLog) {
        await onEditStaffLog(editingLog.id, {
          logType,
          logDate,
          title: logTitle,
          details: logDetails,
        });
      } else {
        await onCreateStaffLog({
          memberId: logMemberId,
          logType,
          logDate,
          title: logTitle,
          details: logDetails,
        });
      }
      setShowLogModal(false);
      setEditingLog(null);
    } catch (err: any) {
      setLogError(err.message || 'Failed to save staff log entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteStaffLogClick = async (id: number) => {
    if (deletingLogId !== null) return;
    setDeletingLogId(id);
    try {
      await onDeleteStaffLog(id);
    } finally {
      setDeletingLogId(null);
    }
  };

  const initials = (fullName: string) =>
    fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase() ?? '')
      .join('');

  const selectedMemberLogs = selectedMember
    ? staffLogs.filter((l) => l.memberId === selectedMember.id)
    : [];
  const selectedMemberExpenses = selectedMember
    ? expenses.filter((e) => e.memberId === selectedMember.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Toolbar: Search Bar + Add Member + Staff Logs + PDF Export */}
      <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search team members by name..."
              aria-label="Search team members by name"
              className="w-full pl-10 pr-4 py-2 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#384375]/20 focus:border-[#384375]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs text-slate-500 font-mono tabular-nums mr-1">
              {filteredMembers.length} of {members.length} personnel
            </span>

            <button
              type="button"
              onClick={() =>
                exportAllStaffAndLogsPdf(
                  members,
                  canSeeStaffLogs ? staffLogs : [],
                  canSeeLeave,
                  canSeeStaffLogs,
                  userIsBudgetOfficer
                )
              }
              className="px-3.5 py-2 text-xs font-medium text-[#262A34] bg-[#E9EFFA] border border-[#5D6BB4]/35 hover:bg-[#DCE4F4] rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#384375]" />
              <span>
                {canSeeStaffLogs ? 'Export Roster & Logs PDF' : 'Export Roster PDF'}
              </span>
            </button>

            {canEditStaff && (
              <>
                <button
                  type="button"
                  onClick={() => openAddStaffLogModal()}
                  disabled={members.length === 0}
                  className="px-3.5 py-2 bg-white hover:bg-[#E9EFFA] text-[#384375] border border-[#5D6BB4]/45 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>Add Staff Log</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFormError(null);
                    setAvatarImage(null);
                    setShowAddModal(true);
                  }}
                  className="px-4 py-2 bg-[#384375] hover:bg-[#2A335C] text-white text-xs font-medium rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>Add Squad Member</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Designation Filter Tabs */}
        <div className="flex flex-wrap items-center gap-1 p-1 bg-white/75 border border-[#5D6BB4]/30 rounded-lg">
          {['All', ...DESIGNATIONS].map((role) => (
            <button
              key={role}
              type="button"
              onClick={() => setDesignationFilter(role)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                designationFilter === role
                  ? 'bg-[#384375] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-white hover:text-[#262A34]'
              }`}
            >
              {role}
            </button>
          ))}
        </div>
      </div>

      {/* Individual Member Tiles Grid — Click any tile to view specific staff info & logbook */}
      {filteredMembers.length === 0 ? (
        <div className="seagull-camo-surface border border-blue-200 rounded-xl p-12 text-center shadow-xs">
          <p className="text-base font-medium text-slate-800">
            No matching squad members found
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Adjust your name search or designation filter to see personnel tiles.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredMembers.map((member) => {
            const isSelf = member.id === currentMemberId;
            const memberLogCount = staffLogs.filter(
              (l) => l.memberId === member.id
            ).length;
            return (
              <div
                key={member.id}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setSelectedMemberId(member.id);
                  setDetailTab(canSeeStaffLogs ? 'logs' : 'expenses');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedMemberId(member.id);
                    setDetailTab(canSeeStaffLogs ? 'logs' : 'expenses');
                  }
                }}
                className="seagull-camo-surface border border-blue-200 hover:border-blue-500 rounded-xl p-5 flex flex-col justify-between transition-colors cursor-pointer group focus:outline-none focus:ring-2 focus:ring-blue-600/30 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {member.avatarImage ? (
                        <img
                          src={member.avatarImage}
                          alt={member.name}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#0F294D] text-white flex items-center justify-center text-sm font-semibold font-display shrink-0">
                          {initials(member.name)}
                        </div>
                      )}
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-slate-900 group-hover:text-[#1D4ED8] truncate transition-colors">
                          {member.name}
                        </h3>
                        <p className="text-xs text-slate-500 truncate">
                          {member.rank} ·{' '}
                          <span className="font-mono text-blue-700 font-medium">
                            {member.serviceNumber}
                          </span>
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-blue-600 shrink-0 mt-1 transition-colors" />
                  </div>

                  {/* Clean unboxed metadata rows */}
                  <div className="mt-4 pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Designation</span>
                      <span className="font-semibold text-[#0F294D]">
                        {member.designation}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Portal Login ID</span>
                      <span className="font-mono text-slate-800">
                        {member.loginId}
                      </span>
                    </div>

                    {canSeeStaffLogs && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-500">Staff Logs</span>
                        <span className="font-mono text-blue-700 font-medium">
                          {memberLogCount} {memberLogCount === 1 ? 'entry' : 'entries'}
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-500">Credentials</span>
                      <span
                        className={
                          member.hasPassword
                            ? 'text-emerald-700 font-medium inline-flex items-center gap-1'
                            : 'text-amber-700 font-medium'
                        }
                      >
                        {member.hasPassword ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Password Active
                          </>
                        ) : (
                          'Password Not Set'
                        )}
                      </span>
                    </div>

                    {userIsBudgetOfficer && (
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-slate-500">Approved Spend</span>
                        <span className="font-mono tabular-nums font-semibold text-[#262A34]">
                          {formatCurrency(member.totalApprovedCents)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {canEditStaff && (
                  <div
                    className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(member)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setResetTarget(member);
                          setNewPassword('');
                          setResetMsg(null);
                        }}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>
                          {member.hasPassword ? 'Password' : 'Set Password'}
                        </span>
                      </button>
                    </div>

                    {!isSelf && (
                      <button
                        type="button"
                        disabled={deletingId === member.id}
                        onClick={() => handleDeleteClick(member.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                        title={`Remove ${member.name}`}
                        aria-label={`Remove ${member.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Specific Staff Info & Logbook Modal (opened by clicking any staff tile) */}
      {selectedMember && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedMemberId(null)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl overflow-hidden shadow-xl my-8"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Digital Pixel Camo Header Strip */}
            <div className="relative bg-[#1D2230] text-white px-6 py-5 overflow-hidden">
              <img
                src="/assets/aistudio/IMG-20261003-WA0036_a5bd9d87.jpg"
                alt="Staff dossier banner"
                className="absolute inset-0 w-full h-full object-cover opacity-70"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-[#171B26]/92 via-[#2A335C]/78 to-[#171B26]/86" />
              <div className="relative z-10 flex items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  {selectedMember.avatarImage ? (
                    <img
                      src={selectedMember.avatarImage}
                      alt={selectedMember.name}
                      className="w-16 h-16 rounded-xl object-cover border-2 border-white/30 shrink-0 bg-white"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-white/15 border border-white/25 text-white flex items-center justify-center text-lg font-bold font-display shrink-0">
                      {initials(selectedMember.name)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-xl font-bold font-display text-white truncate">
                      {selectedMember.rank} {selectedMember.name}
                    </h3>
                    <p className="text-xs text-[#DCE4F4] mt-0.5">
                      {selectedMember.designation} ·{' '}
                      <span className="font-mono">{selectedMember.serviceNumber}</span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedMemberId(null)}
                  className="p-1.5 text-[#DCE4F4] hover:text-white rounded-lg cursor-pointer"
                  aria-label="Close staff profile"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
              {/* Key Info Grid */}
              <div
                className={`grid grid-cols-2 ${
                  userIsBudgetOfficer ? 'sm:grid-cols-4' : 'sm:grid-cols-2'
                } gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs items-center`}
              >
                <div>
                  <span className="text-slate-500 block">Portal Login ID</span>
                  <span className="font-mono font-semibold text-slate-900 mt-0.5 block">
                    {selectedMember.loginId}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Email</span>
                  <span className="font-medium text-slate-900 mt-0.5 block truncate">
                    {selectedMember.email || 'Not linked'}
                  </span>
                </div>
                {userIsBudgetOfficer && (
                  <>
                    <div>
                      <span className="text-slate-500 block">Approved Spend</span>
                      <span className="font-mono tabular-nums font-semibold text-[#262A34] mt-0.5 block">
                        {formatCurrency(selectedMember.totalApprovedCents)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Pending Requests</span>
                      <span className="font-mono tabular-nums font-semibold text-[#384375] mt-0.5 block">
                        {selectedMember.pendingCount}
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                {canSeeStaffLogs || userIsBudgetOfficer ? (
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {canSeeStaffLogs && (
                      <button
                        type="button"
                        onClick={() => setDetailTab('logs')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                          detailTab === 'logs'
                            ? 'bg-white text-[#262A34] shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Staff Logs ({selectedMemberLogs.length})</span>
                      </button>
                    )}
                    {userIsBudgetOfficer && (
                      <button
                        type="button"
                        onClick={() => setDetailTab('expenses')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md inline-flex items-center gap-1.5 cursor-pointer ${
                          detailTab === 'expenses' || !canSeeStaffLogs
                            ? 'bg-white text-[#262A34] shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span>Expense Logs ({selectedMemberExpenses.length})</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="text-xs font-medium text-slate-500">
                    Squad Personnel Dossier
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportStaffMemberDetailPdf(
                        selectedMember,
                        canSeeStaffLogs ? selectedMemberLogs : [],
                        userIsBudgetOfficer ? selectedMemberExpenses : [],
                        canSeeLeave,
                        canSeeStaffLogs,
                        userIsBudgetOfficer
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium text-[#262A34] bg-[#E9EFFA] border border-[#5D6BB4]/35 hover:bg-[#DCE4F4] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#384375]" />
                    <span>Export PDF</span>
                  </button>

                  {canEditStaff && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEditModal(selectedMember)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit Profile / Designation</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddStaffLogModal(selectedMember.id)}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Staff Log Entry</span>
                      </button>
                    </>
                  )}
                </div>
              </div>

              {canSeeStaffLogs && (detailTab === 'logs' || !userIsBudgetOfficer) ? (
                selectedMemberLogs.length === 0 ? (
                  <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center">
                    <BookOpen className="w-7 h-7 text-blue-300 mx-auto" />
                    <p className="text-sm font-medium text-slate-700 mt-2">
                      No staff log entries recorded yet
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      {canEditStaff
                        ? 'Click "Add Staff Log Entry" to record duty, training, deployment, or commendation logs.'
                        : 'Commanders, Deputy Commanders, and Team Leaders can record staff log entries here.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {selectedMemberLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-4 bg-white hover:bg-blue-50/20 flex items-start justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs">
                            <span className="font-semibold text-[#1D4ED8]">
                              {log.logType}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono tabular-nums text-slate-500 inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3" />
                              {log.logDate}
                            </span>
                            {log.authorName && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="text-slate-500">
                                  Recorded by {log.authorName}
                                </span>
                              </>
                            )}
                          </div>
                          <h4 className="text-sm font-semibold text-slate-900">
                            {log.title}
                          </h4>
                          <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-wrap">
                            {log.details}
                          </p>
                        </div>

                        {canEditStaff && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditStaffLogModal(log)}
                              className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                              title="Edit staff log entry"
                              aria-label={`Edit ${log.title}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingLogId === log.id}
                              onClick={() => handleDeleteStaffLogClick(log.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-40 rounded-md cursor-pointer"
                              title="Delete staff log entry"
                              aria-label={`Delete ${log.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )
              ) : !userIsBudgetOfficer ? null : selectedMemberExpenses.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-xl p-8 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No expense submissions on record
                  </p>
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                        <th className="py-2.5 px-4">Date</th>
                        <th className="py-2.5 px-4">Title &amp; Notes</th>
                        <th className="py-2.5 px-4">Category</th>
                        <th className="py-2.5 px-4 text-right">Amount (MVR)</th>
                        <th className="py-2.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedMemberExpenses.map((exp) => (
                        <tr key={exp.id} className="hover:bg-blue-50/20">
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {exp.expenseDate}
                          </td>
                          <td className="py-2.5 px-4">
                            <p className="font-medium text-slate-900">{exp.title}</p>
                            {exp.description && (
                              <p className="text-slate-500 mt-0.5">
                                {exp.description}
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-slate-700">
                            {exp.category}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F294D] whitespace-nowrap">
                            {formatCurrency(exp.amountCents)}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-slate-700">
                            {exp.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Staff Log Modal */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-900">
                {editingLog ? 'Edit Staff Log Entry' : 'Add Staff Log Entry'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setShowLogModal(false);
                  setEditingLog(null);
                }}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {logError && (
              <div className="mt-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{logError}</span>
              </div>
            )}

            <form onSubmit={handleStaffLogSubmit} className="mt-4 space-y-3.5">
              {!editingLog && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Squad Member
                  </label>
                  <select
                    value={logMemberId}
                    onChange={(e) => setLogMemberId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.rank} {m.name} ({m.serviceNumber})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Log Category
                  </label>
                  <select
                    value={logType}
                    onChange={(e) => setLogType(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    {STAFF_LOG_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Log Date
                  </label>
                  <input
                    type="date"
                    required
                    value={logDate}
                    onChange={(e) => setLogDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Log Title
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={logTitle}
                  onChange={(e) => setLogTitle(e.target.value)}
                  placeholder="Night Patrol Watch / Training Certification"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Entry Details
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={2}
                  value={logDetails}
                  onChange={(e) => setLogDetails(e.target.value)}
                  placeholder="Record operational notes, evaluation, assignment, or commendation..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowLogModal(false);
                    setEditingLog(null);
                  }}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {submitting
                    ? 'Saving...'
                    : editingLog
                    ? 'Save Log Entry'
                    : 'Record Staff Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Member Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 shadow-lg my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Add Squad Member
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Assign photo, rank, service number, designation, and login credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              {/* Staff Photo Upload */}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Staff Photo
                </label>
                <div className="flex items-center gap-4">
                  {avatarImage ? (
                    <img
                      src={avatarImage}
                      alt="Member preview"
                      className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-blue-50 border border-dashed border-blue-200 flex items-center justify-center text-xs text-blue-700 shrink-0">
                      Photo
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) =>
                          handleAvatarUpload(
                            e.target.files?.[0],
                            setAvatarImage,
                            setFormError
                          )
                        }
                      />
                    </label>
                    {avatarImage && (
                      <button
                        type="button"
                        onClick={() => setAvatarImage(null)}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Jordan Blake"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Rank
                  </label>
                  <input
                    type="text"
                    required
                    value={rank}
                    onChange={(e) => setRank(e.target.value)}
                    placeholder="Lieutenant"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Service Number
                  </label>
                  <input
                    type="text"
                    required
                    value={serviceNumber}
                    onChange={(e) => setServiceNumber(e.target.value)}
                    placeholder="SG-4510"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Designation
                  </label>
                  <select
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  >
                    {DESIGNATIONS.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-100">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Login ID
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    placeholder="jblake.sg"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Password (min 6 chars)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Assign login password"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Email (optional)
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="jblake@squad.org"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Adding Member...' : 'Create Member Tile'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Member Modal — Allows First Commander & Managers to Change Designation */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 shadow-lg my-8">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-semibold text-slate-900">
                  Edit Squad Member
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Update profile photo, rank, service number, designation, or login details.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editError && (
              <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{editError}</span>
              </div>
            )}

            <form onSubmit={handleEditSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Staff Photo
                </label>
                <div className="flex items-center gap-4">
                  {editAvatar ? (
                    <img
                      src={editAvatar}
                      alt={editName}
                      className="w-14 h-14 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-[#0F294D] text-white flex items-center justify-center text-sm font-semibold shrink-0">
                      {initials(editName || editTarget.name)}
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Image</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(e) =>
                          handleAvatarUpload(
                            e.target.files?.[0],
                            setEditAvatar,
                            setEditError
                          )
                        }
                      />
                    </label>
                    {editAvatar && (
                      <button
                        type="button"
                        onClick={() => setEditAvatar(null)}
                        className="text-xs text-red-600 hover:underline cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Rank
                  </label>
                  <input
                    type="text"
                    required
                    value={editRank}
                    onChange={(e) => setEditRank(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Service Number
                  </label>
                  <input
                    type="text"
                    required
                    value={editServiceNum}
                    onChange={(e) => setEditServiceNum(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Designation
                  </label>
                  <select
                    value={editDesignation}
                    onChange={(e) => setEditDesignation(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    {DESIGNATIONS.map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                  {editTarget.id === currentMemberId && (
                    <p className="text-[11px] text-blue-700 mt-1">
                      Updating your designation adjusts your portal role permissions immediately.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Portal Login ID
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={editLoginId}
                    onChange={(e) => setEditLoginId(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Email (optional)
                  </label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Member Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Set / Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-semibold text-slate-900">
                Set Portal Password
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-3">
              Update login password for{' '}
              <span className="font-semibold text-slate-800">
                {resetTarget.rank} {resetTarget.name}
              </span>{' '}
              (Login ID: <span className="font-mono">{resetTarget.loginId}</span>).
            </p>
            {resetMsg && (
              <p className="text-xs text-red-600 mt-2">{resetMsg}</p>
            )}
            <form onSubmit={handleResetSubmit} className="mt-4 space-y-3">
              <input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 6 characters)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-3.5 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg cursor-pointer"
                >
                  Save Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
