import React, { useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardPlus,
  FileText,
  PlaneTakeoff,
  Search,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import {
  canViewStaffLeave,
  DESIGNATIONS,
  SquadMemberDTO,
  STAFF_LEAVE_OPTIONS,
  StaffLogDTO,
} from '../shared/types';
import { exportStaffLeavePdf } from '../lib/pdfExport';

interface StaffLeaveViewProps {
  members: SquadMemberDTO[];
  staffLogs: StaffLogDTO[];
  currentDesignation: string;
  onUpdateMemberStatus: (memberId: number, status: string) => Promise<void>;
  onCreateStaffLog: (payload: {
    memberId: number;
    logType: string;
    title: string;
    details: string;
    logDate: string;
  }) => Promise<void>;
}

export const StaffLeaveView: React.FC<StaffLeaveViewProps> = ({
  members,
  staffLogs,
  currentDesignation,
  onUpdateMemberStatus,
  onCreateStaffLog,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [designationFilter, setDesignationFilter] = useState<string>('All');
  const [updatingId, setUpdatingId] = useState<number | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Quick leave note modal
  const todayStr = new Date().toISOString().slice(0, 10);
  const [noteMember, setNoteMember] = useState<SquadMemberDTO | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDate, setNoteDate] = useState(todayStr);
  const [noteDetails, setNoteDetails] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  if (!canViewStaffLeave(currentDesignation)) {
    return (
      <div className="seagull-camo-surface border border-blue-200 rounded-xl p-10 text-center max-w-xl mx-auto shadow-xs">
        <ShieldAlert className="w-10 h-10 text-blue-700 mx-auto" />
        <h2 className="text-lg font-semibold text-[#0F294D] mt-3">
          Restricted Command Section
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Staff Leave Details can only be viewed and managed by Commanders, Deputy Commanders, and Team Leaders.
        </p>
      </div>
    );
  }

  const handleStatusSelect = async (memberId: number, newStatus: string) => {
    setActionError(null);
    setUpdatingId(memberId);
    try {
      await onUpdateMemberStatus(memberId, newStatus);
      setSavedId(memberId);
      setTimeout(() => {
        setSavedId((prev) => (prev === memberId ? null : prev));
      }, 1800);
    } catch (err: any) {
      setActionError(err?.message || 'Failed to update staff leave status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const openLeaveNoteModal = (member: SquadMemberDTO) => {
    setNoteMember(member);
    setNoteTitle(`Leave Status: ${member.status}`);
    setNoteDate(todayStr);
    setNoteDetails('');
    setNoteError(null);
  };

  const handleSaveLeaveNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteMember) return;
    setNoteError(null);
    setSavingNote(true);
    try {
      await onCreateStaffLog({
        memberId: noteMember.id,
        logType: 'Duty',
        title: noteTitle,
        details: noteDetails,
        logDate: noteDate,
      });
      setNoteMember(null);
    } catch (err: any) {
      setNoteError(err?.message || 'Failed to save leave note.');
    } finally {
      setSavingNote(false);
    }
  };

  const getStatusTextClass = (memberStatus: string) => {
    if (memberStatus === 'Active') return 'text-emerald-700 font-semibold';
    if (memberStatus === 'Deployed') return 'text-blue-700 font-semibold';
    if (memberStatus === 'On Leave') return 'text-amber-700 font-semibold';
    if (memberStatus === 'Official Leave') return 'text-indigo-700 font-semibold';
    if (memberStatus === '72hrs Leave') return 'text-orange-700 font-semibold';
    if (memberStatus === 'Medical Leave') return 'text-rose-700 font-semibold';
    return 'text-slate-700 font-medium';
  };

  const initials = (fullName: string) =>
    fullName
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((n) => n[0]?.toUpperCase() ?? '')
      .join('');

  const filteredMembers = members.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.rank.toLowerCase().includes(q) ||
      m.serviceNumber.toLowerCase().includes(q);
    const matchesRole =
      designationFilter === 'All' || m.designation === designationFilter;
    const matchesStatus =
      statusFilter === 'All'
        ? true
        : statusFilter === 'All Leave'
        ? STAFF_LEAVE_OPTIONS.includes(m.status as any)
        : m.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const activeCount = members.filter((m) => m.status === 'Active').length;
  const deployedCount = members.filter((m) => m.status === 'Deployed').length;
  const onAnyLeaveCount = members.filter((m) =>
    STAFF_LEAVE_OPTIONS.includes(m.status as any)
  ).length;

  const leaveBreakdown = STAFF_LEAVE_OPTIONS.map((opt) => ({
    label: opt,
    count: members.filter((m) => m.status === opt).length,
  }));

  return (
    <div className="space-y-6">
      {/* Command Header Strip */}
      <div className="relative rounded-2xl overflow-hidden bg-[#1D2230] text-white border border-[#384375]">
        <img
          src="/assets/aistudio/IMG-20261003-WA0036_a5bd9d87.jpg"
          alt="SEAGULL Digital Pixel Camouflage Header"
          className="absolute inset-0 w-full h-full object-cover opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#171B26]/92 via-[#2A335C]/75 to-[#171B26]/82" />
        <div className="relative z-10 px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#DCE4F4] tracking-wide">
              COMMAND &amp; TEAM LEADERSHIP ACCESS ONLY
            </p>
            <h2 className="text-xl sm:text-2xl font-bold font-display text-white mt-0.5">
              Staff Leave Details &amp; Duty Availability
            </h2>
            <p className="text-xs text-[#DCE4F4]/90 mt-1">
              Manage On Leave, Official Leave, 72hrs Leave, Medical Leave, and Duty status across all squad personnel.
            </p>
          </div>
          <button
            type="button"
            onClick={() => exportStaffLeavePdf(filteredMembers)}
            className="px-4 py-2.5 bg-white hover:bg-[#EDF2FC] text-[#262A34] text-xs font-semibold rounded-lg inline-flex items-center gap-2 shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-[#384375]" />
            <span>Export Staff Leave PDF</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="seagull-camo-surface border border-blue-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Total Personnel
            </span>
            <Users className="w-4 h-4 text-blue-700" />
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-[#0F294D] mt-2">
            {members.length}
          </p>
          <p className="text-xs text-slate-600 mt-1.5">
            Tracked in leave registry
          </p>
        </div>

        <div className="seagull-camo-surface border border-blue-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Active Duty
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-emerald-700 mt-2">
            {activeCount}
          </p>
          <p className="text-xs text-slate-600 mt-1.5">
            Available for immediate tasking
          </p>
        </div>

        <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Deployed
            </span>
            <PlaneTakeoff className="w-4 h-4 text-[#384375]" />
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-[#384375] mt-2">
            {deployedCount}
          </p>
          <p className="text-xs text-slate-600 mt-1.5">
            On active operational deployment
          </p>
        </div>

        <div className="seagull-camo-surface border border-blue-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-600">
              Staff On Leave
            </span>
            <CalendarClock className="w-4 h-4 text-amber-700" />
          </div>
          <p className="text-3xl font-semibold font-mono tabular-nums text-amber-700 mt-2">
            {onAnyLeaveCount}
          </p>
          <p className="text-[11px] text-slate-600 mt-1.5 leading-snug font-mono tabular-nums">
            {leaveBreakdown.map((b) => `${b.label}: ${b.count}`).join(' · ')}
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="seagull-camo-surface border border-blue-200 rounded-xl p-5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search personnel by name, rank, or ID..."
                aria-label="Search personnel leave records"
                className="w-full pl-10 pr-4 py-2 text-sm bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by staff leave status"
              className="px-3 py-2 text-xs font-medium text-slate-800 bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:border-blue-600"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Deployed">Deployed</option>
              <option value="All Leave">All On Leave</option>
              <optgroup label="Staff Leave Options">
                {STAFF_LEAVE_OPTIONS.map((lv) => (
                  <option key={lv} value={lv}>
                    {lv}
                  </option>
                ))}
              </optgroup>
            </select>

            <select
              value={designationFilter}
              onChange={(e) => setDesignationFilter(e.target.value)}
              aria-label="Filter by designation"
              className="px-3 py-2 text-xs font-medium text-slate-800 bg-white/95 border border-blue-200 rounded-lg focus:outline-none focus:border-blue-600"
            >
              <option value="All">All Designations</option>
              {DESIGNATIONS.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
          </div>

          <span className="text-xs text-slate-600 font-mono tabular-nums">
            Showing {filteredMembers.length} of {members.length} staff
          </span>
        </div>

        {actionError && (
          <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}
      </div>

      {/* Staff Leave Details Table */}
      <div className="seagull-camo-surface border border-blue-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-white/75 border-b border-blue-200 text-xs font-semibold text-[#0F294D]">
                <th className="py-3.5 px-5">Personnel</th>
                <th className="py-3.5 px-4">Designation</th>
                <th className="py-3.5 px-4">Current Status</th>
                <th className="py-3.5 px-4">Staff Leave Dropdown</th>
                <th className="py-3.5 px-4">Latest Duty / Leave Note</th>
                <th className="py-3.5 px-5 text-right">Log Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-blue-100/80 text-sm">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-10 text-center text-sm text-slate-500 bg-white/60"
                  >
                    No squad personnel match the selected leave filters.
                  </td>
                </tr>
              ) : (
                filteredMembers.map((member) => {
                  const latestNote = staffLogs.find(
                    (l) =>
                      l.memberId === member.id &&
                      (l.logType === 'Duty' ||
                        l.title.toLowerCase().includes('leave'))
                  );
                  return (
                    <tr
                      key={member.id}
                      className="bg-white/70 hover:bg-blue-50/60 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          {member.avatarImage ? (
                            <img
                              src={member.avatarImage}
                              alt={member.name}
                              className="w-10 h-10 rounded-lg object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-[#0F294D] text-white flex items-center justify-center text-xs font-semibold shrink-0">
                              {initials(member.name)}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-slate-900">
                              {member.rank} {member.name}
                            </p>
                            <p className="text-xs font-mono text-blue-700">
                              {member.serviceNumber}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-xs font-medium text-[#0F294D]">
                        {member.designation}
                      </td>

                      <td className="py-3.5 px-4 text-xs">
                        <span className={getStatusTextClass(member.status)}>
                          {member.status}
                        </span>
                        {savedId === member.id && (
                          <span className="ml-2 text-[11px] text-emerald-700">
                            Saved
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <select
                          value={member.status}
                          disabled={updatingId === member.id}
                          onChange={(e) =>
                            handleStatusSelect(member.id, e.target.value)
                          }
                          aria-label={`Select leave or duty status for ${member.name}`}
                          className={`px-3 py-1.5 text-xs bg-white border border-blue-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 cursor-pointer disabled:opacity-50 ${getStatusTextClass(
                            member.status
                          )}`}
                        >
                          <optgroup label="Duty Status">
                            <option value="Active">Active</option>
                            <option value="Deployed">Deployed</option>
                          </optgroup>
                          <optgroup label="Staff Leave Options">
                            {STAFF_LEAVE_OPTIONS.map((lv) => (
                              <option key={lv} value={lv}>
                                {lv}
                              </option>
                            ))}
                          </optgroup>
                        </select>
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                        {latestNote ? (
                          <div>
                            <p className="font-medium text-slate-800 truncate">
                              {latestNote.title}
                            </p>
                            <p className="text-[11px] text-slate-500 font-mono">
                              {latestNote.logDate}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">No leave note logged</span>
                        )}
                      </td>

                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => openLeaveNoteModal(member)}
                          className="px-3 py-1.5 text-xs font-medium text-[#384375] bg-[#E9EFFA] hover:bg-[#DCE4F4] border border-[#5D6BB4]/35 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <ClipboardPlus className="w-3.5 h-3.5" />
                          <span>Log Leave Note</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Leave Note Modal */}
      {noteMember && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Log Staff Leave Details
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {noteMember.rank} {noteMember.name} ({noteMember.serviceNumber})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setNoteMember(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {noteError && (
              <div className="mt-3 p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{noteError}</span>
              </div>
            )}

            <form onSubmit={handleSaveLeaveNote} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Leave Entry Title
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Effective Date
                </label>
                <input
                  type="date"
                  required
                  value={noteDate}
                  onChange={(e) => setNoteDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Leave Dates &amp; Remarks
                </label>
                <textarea
                  rows={3}
                  required
                  minLength={2}
                  value={noteDetails}
                  onChange={(e) => setNoteDetails(e.target.value)}
                  placeholder="Specify leave duration, return date, and authorized notes..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNoteMember(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingNote}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {savingNote ? 'Saving...' : 'Save Leave Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
