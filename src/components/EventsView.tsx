import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileText,
  Film,
  ImagePlus,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  canManageBudgets,
  canManageEvents,
  EventReviewReportDTO,
  SquadEventDTO,
  SquadMemberDTO,
} from '../shared/types';
import { apiFetch, compressImageFile, formatCurrency } from '../lib/api';
import { exportEventReviewsPdf, exportEventsPdf } from '../lib/pdfExport';

interface EventsViewProps {
  token: string | null;
  events: SquadEventDTO[];
  allEvents: SquadEventDTO[];
  eventReviews: EventReviewReportDTO[];
  members: SquadMemberDTO[];
  currentDesignation: string;
  onCreateEvent: (payload: {
    title: string;
    eventDate: string;
    eventTime: string;
    location: string;
    coordinatorId: number | null;
    estimatedBudgetMvr: number;
    description: string;
    priority: string;
  }) => Promise<void>;
  onEditEvent: (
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
  ) => Promise<void>;
  onUpdateEventBudget?: (
    id: number,
    estimatedBudgetMvr: number
  ) => Promise<void>;
  onDeleteEvent: (id: number) => Promise<void>;
  onCreateReview: (payload: {
    eventId: number | null;
    eventTitle: string;
    eventDate: string;
    location: string;
    reportSummary: string;
    lessonsLearned: string;
    photos: string[];
  }) => Promise<void>;
  onEditReview: (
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
  ) => Promise<void>;
  onDeleteReview: (id: number) => Promise<void>;
}

export const EventsView: React.FC<EventsViewProps> = ({
  token,
  events,
  allEvents,
  eventReviews,
  members,
  currentDesignation,
  onCreateEvent,
  onEditEvent,
  onUpdateEventBudget,
  onDeleteEvent,
  onCreateReview,
  onEditReview,
  onDeleteReview,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [eventTime, setEventTime] = useState('09:00');
  const [location, setLocation] = useState('');
  const [coordinatorId, setCoordinatorId] = useState<string>('');
  const [estimatedBudgetMvr, setEstimatedBudgetMvr] = useState('0');
  const [priority, setPriority] = useState('Standard');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit event state
  const [editTarget, setEditTarget] = useState<SquadEventDTO | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editCoordinatorId, setEditCoordinatorId] = useState('');
  const [editBudgetMvr, setEditBudgetMvr] = useState('0');
  const [editPriority, setEditPriority] = useState('Standard');
  const [editDescription, setEditDescription] = useState('');

  // Focused Edit Event Budget modal (for Budget Officer & Budget Admins)
  const [budgetEditTarget, setBudgetEditTarget] =
    useState<SquadEventDTO | null>(null);
  const [budgetEditMvr, setBudgetEditMvr] = useState('0');
  const [budgetEditError, setBudgetEditError] = useState<string | null>(null);

  // Briefing Video Generator state
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [videoPrompt, setVideoPrompt] = useState(
    'Crisp blue and white maritime squadron briefing animation showing a coastal operations map, tactical readiness routes, and clean modern aviation typography.'
  );
  const [generatingVideo, setGeneratingVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [generatedVideoUrl, setGeneratedVideoUrl] = useState<string | null>(
    null
  );

  // After-Review Reports state
  const [reviewSearch, setReviewSearch] = useState('');
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [editingReview, setEditingReview] =
    useState<EventReviewReportDTO | null>(null);
  const [reviewEventId, setReviewEventId] = useState<string>('');
  const [reviewEventTitle, setReviewEventTitle] = useState('');
  const [reviewEventDate, setReviewEventDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [reviewLocation, setReviewLocation] = useState('');
  const [reviewSummary, setReviewSummary] = useState('');
  const [reviewLessons, setReviewLessons] = useState('');
  const [reviewPhotos, setReviewPhotos] = useState<string[]>([]);
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Photo lightbox state
  const [lightbox, setLightbox] = useState<{
    title: string;
    photos: string[];
    index: number;
  } | null>(null);

  const isEventManager = canManageEvents(currentDesignation);
  const isBudgetAdmin =
    canManageBudgets(currentDesignation) && Boolean(onUpdateEventBudget);

  const filteredReviews = useMemo(() => {
    const q = reviewSearch.trim().toLowerCase();
    if (!q) return eventReviews;
    return eventReviews.filter(
      (r) =>
        r.eventTitle.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q) ||
        r.reportSummary.toLowerCase().includes(q) ||
        r.lessonsLearned.toLowerCase().includes(q) ||
        (r.authorName || '').toLowerCase().includes(q)
    );
  }, [eventReviews, reviewSearch]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onCreateEvent({
        title,
        eventDate,
        eventTime,
        location,
        coordinatorId: coordinatorId ? Number(coordinatorId) : null,
        estimatedBudgetMvr: Number(estimatedBudgetMvr) || 0,
        description,
        priority,
      });
      setTitle('');
      setLocation('');
      setDescription('');
      setShowCreateModal(false);
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (ev: SquadEventDTO) => {
    setEditTarget(ev);
    setEditTitle(ev.title);
    setEditDate(ev.eventDate);
    setEditTime(ev.eventTime);
    setEditLocation(ev.location);
    setEditCoordinatorId(ev.coordinatorId ? String(ev.coordinatorId) : '');
    setEditBudgetMvr((ev.estimatedBudgetCents / 100).toFixed(0));
    setEditPriority(ev.priority);
    setEditDescription(ev.description);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setSubmitting(true);
    try {
      await onEditEvent(editTarget.id, {
        title: editTitle,
        eventDate: editDate,
        eventTime: editTime,
        location: editLocation,
        coordinatorId: editCoordinatorId ? Number(editCoordinatorId) : null,
        ...(isBudgetAdmin
          ? { estimatedBudgetMvr: Number(editBudgetMvr) || 0 }
          : {}),
        description: editDescription,
        priority: editPriority,
      });
      setEditTarget(null);
    } finally {
      setSubmitting(false);
    }
  };

  const openBudgetEditModal = (ev: SquadEventDTO) => {
    setBudgetEditTarget(ev);
    setBudgetEditMvr(
      String((ev.estimatedBudgetCents / 100).toFixed(2).replace(/\.00$/, ''))
    );
    setBudgetEditError(null);
  };

  const handleBudgetEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!budgetEditTarget || !onUpdateEventBudget) return;
    setBudgetEditError(null);
    const parsed = Number(budgetEditMvr);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setBudgetEditError('Please enter a valid non-negative MVR amount.');
      return;
    }
    setSubmitting(true);
    try {
      await onUpdateEventBudget(budgetEditTarget.id, parsed);
      setBudgetEditTarget(null);
    } catch (err: any) {
      setBudgetEditError(err?.message || 'Failed to update event budget.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLoadEventIntoVideo = (ev: SquadEventDTO) => {
    setVideoPrompt(
      `Professional squad mission briefing video in crisp navy blue and white aesthetics for "${ev.title}" at ${ev.location} on ${ev.eventDate}, clean aerial coastal surveillance motion graphics.`
    );
  };

  const handleGenerateVideo = async (e: React.FormEvent) => {
    e.preventDefault();
    setVideoError(null);
    setGeneratingVideo(true);
    try {
      const data = await apiFetch<{
        videoUrl: string;
        aspectRatio: '16:9' | '9:16';
      }>('/api/ai/generate-briefing-video', token, {
        method: 'POST',
        body: JSON.stringify({
          prompt: videoPrompt,
          aspectRatio,
        }),
      });
      setGeneratedVideoUrl(data.videoUrl);
    } catch (err: any) {
      setVideoError(err.message || 'Briefing video generation failed.');
    } finally {
      setGeneratingVideo(false);
    }
  };

  // After-Review Modal Helpers
  const openNewReviewModal = (prefillEvent?: SquadEventDTO) => {
    setEditingReview(null);
    setReviewError(null);
    if (prefillEvent) {
      setReviewEventId(String(prefillEvent.id));
      setReviewEventTitle(prefillEvent.title);
      setReviewEventDate(prefillEvent.eventDate);
      setReviewLocation(prefillEvent.location);
    } else {
      setReviewEventId('');
      setReviewEventTitle('');
      setReviewEventDate(new Date().toISOString().slice(0, 10));
      setReviewLocation('');
    }
    setReviewSummary('');
    setReviewLessons('');
    setReviewPhotos([]);
    setShowReviewModal(true);
  };

  const openEditReviewModal = (review: EventReviewReportDTO) => {
    setEditingReview(review);
    setReviewError(null);
    setReviewEventId(review.eventId ? String(review.eventId) : '');
    setReviewEventTitle(review.eventTitle);
    setReviewEventDate(review.eventDate);
    setReviewLocation(review.location);
    setReviewSummary(review.reportSummary);
    setReviewLessons(review.lessonsLearned);
    setReviewPhotos(review.photos || []);
    setShowReviewModal(true);
  };

  const handleSelectLinkedEvent = (selectedId: string) => {
    setReviewEventId(selectedId);
    if (!selectedId) return;
    const match = allEvents.find((ev) => String(ev.id) === selectedId);
    if (match) {
      setReviewEventTitle(match.title);
      setReviewEventDate(match.eventDate);
      setReviewLocation(match.location);
    }
  };

  const handleReviewPhotoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setReviewError(null);

    const remainingSlots = 8 - reviewPhotos.length;
    if (remainingSlots <= 0) {
      setReviewError('Maximum of 8 completed event pictures allowed per report.');
      e.target.value = '';
      return;
    }

    const chosen = files.slice(0, remainingSlots);
    try {
      const compressed = await Promise.all(
        chosen.map((file) => compressImageFile(file, 1200, 0.8))
      );
      setReviewPhotos((prev) => [...prev, ...compressed].slice(0, 8));
      if (files.length > remainingSlots) {
        setReviewError(
          `Only ${remainingSlots} additional picture(s) added (max 8 per report).`
        );
      }
    } catch (err: any) {
      setReviewError(err?.message || 'Failed to process selected image.');
    } finally {
      e.target.value = '';
    }
  };

  const handleRemovePhoto = (idx: number) => {
    setReviewPhotos((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewSubmitting(true);
    try {
      const payload = {
        eventId: reviewEventId ? Number(reviewEventId) : null,
        eventTitle: reviewEventTitle,
        eventDate: reviewEventDate,
        location: reviewLocation,
        reportSummary: reviewSummary,
        lessonsLearned: reviewLessons,
        photos: reviewPhotos,
      };
      if (editingReview) {
        await onEditReview(editingReview.id, payload);
      } else {
        await onCreateReview(payload);
      }
      setShowReviewModal(false);
    } catch (err: any) {
      setReviewError(err?.message || 'Failed to save after-review report.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Upcoming Squad Events */}
        <div className="xl:col-span-7 seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#5D6BB4]/25">
            <div>
              <h2 className="text-lg font-semibold text-[#262A34]">
                Upcoming Squad Events
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Events listed here trigger real-time notifications on the main Command Dashboard.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => exportEventsPdf(events)}
                className="px-3.5 py-2 text-xs font-medium text-[#262A34] bg-[#E9EFFA] border border-[#5D6BB4]/35 hover:bg-[#DCE4F4] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-[#384375]" />
                <span>Export PDF</span>
              </button>
              {isEventManager && (
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="px-3.5 py-2 bg-[#384375] hover:bg-[#2A335C] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Schedule Event</span>
                </button>
              )}
            </div>
          </div>

          {events.length === 0 ? (
            <div className="py-10 text-center">
              <Calendar className="w-8 h-8 text-[#5D6BB4]/50 mx-auto" />
              <p className="text-sm font-medium text-slate-700 mt-2">
                No upcoming events scheduled
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#DCE4F4]">
              {events.map((ev) => (
                <div key={ev.id} className="py-4 first:pt-1 last:pb-0">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-semibold text-[#262A34]">
                        {ev.title}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono tabular-nums text-[#384375] font-medium">
                          {ev.eventDate} · {ev.eventTime}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {ev.location}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            ev.priority === 'Critical'
                              ? 'text-red-700 font-semibold'
                              : ev.priority === 'High'
                              ? 'text-amber-700 font-semibold'
                              : 'text-slate-600'
                          }
                        >
                          {ev.priority} Priority
                        </span>
                      </div>
                      {ev.description && (
                        <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                          {ev.description}
                        </p>
                      )}
                      <p className="text-xs text-slate-500 mt-1.5">
                        Lead: {ev.coordinatorName || 'Unassigned'}
                        {isBudgetAdmin && (
                          <>
                            {' · Est. Budget: '}
                            <span className="font-mono tabular-nums font-medium text-slate-800">
                              {formatCurrency(ev.estimatedBudgetCents)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                      {isEventManager && (
                        <button
                          type="button"
                          onClick={() => openNewReviewModal(ev)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#262A34] bg-slate-100 hover:bg-[#E9EFFA] hover:text-[#384375] rounded-md whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ClipboardCheck className="w-3.5 h-3.5" />
                          <span>After-Review</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleLoadEventIntoVideo(ev)}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#384375] bg-[#E9EFFA] hover:bg-[#DCE4F4] rounded-md whitespace-nowrap cursor-pointer"
                      >
                        Use in Video
                      </button>
                      {isBudgetAdmin && !isEventManager && (
                        <button
                          type="button"
                          onClick={() => openBudgetEditModal(ev)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#262A34] bg-white border border-[#5D6BB4]/35 hover:bg-[#E9EFFA] rounded-md whitespace-nowrap inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5 text-[#384375]" />
                          <span>Edit Budget</span>
                        </button>
                      )}
                      {isEventManager && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditModal(ev)}
                            className="p-1.5 text-slate-500 hover:text-[#384375] hover:bg-[#E9EFFA] rounded-md cursor-pointer"
                            aria-label={`Edit ${ev.title}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteEvent(ev.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                            aria-label={`Delete ${ev.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Briefing Video Generation Studio */}
        <div className="xl:col-span-5 seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 space-y-4 shadow-xs">
          <div className="pb-4 border-b border-[#5D6BB4]/25">
            <div className="flex items-center gap-2 text-[#384375] text-xs font-medium">
              <Film className="w-4 h-4" />
              <span>Mission &amp; Event Briefing Video</span>
            </div>
            <h2 className="text-lg font-semibold text-[#262A34] mt-1">
              Generate Briefing Video
            </h2>
            <p className="text-xs text-slate-600 mt-1">
              Create a visual mission or operational summary clip in 16:9 landscape or 9:16 portrait format.
            </p>
          </div>

          <form onSubmit={handleGenerateVideo} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Aspect Ratio
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 bg-white/80 border border-[#5D6BB4]/30 rounded-lg">
                {(['16:9', '9:16'] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => setAspectRatio(ratio)}
                    className={`py-2 px-3 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      aspectRatio === ratio
                        ? 'bg-[#384375] text-white shadow-sm'
                        : 'text-slate-700 hover:text-[#262A34]'
                    }`}
                  >
                    {ratio === '16:9' ? '16:9 Landscape' : '9:16 Portrait'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Briefing Scene Prompt
              </label>
              <textarea
                rows={4}
                required
                minLength={8}
                value={videoPrompt}
                onChange={(e) => setVideoPrompt(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:border-[#384375]"
              />
            </div>

            <button
              type="submit"
              disabled={generatingVideo}
              className="w-full py-2.5 px-4 bg-[#384375] hover:bg-[#2A335C] disabled:opacity-60 text-white text-xs font-medium rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Film className="w-4 h-4" />
              <span>
                {generatingVideo
                  ? 'Generating Briefing Video...'
                  : 'Generate Briefing Video'}
              </span>
            </button>
          </form>

          {videoError && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{videoError}</span>
            </div>
          )}

          {generatedVideoUrl && (
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <video
                src={generatedVideoUrl}
                controls
                className="w-full rounded-lg border border-slate-200 bg-slate-950"
              />
              <a
                href={generatedVideoUrl}
                download="seagull-briefing.mp4"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#384375] hover:underline"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download Briefing Clip (MP4)</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Full-Width Section: Completed Events — After-Review Reports */}
      <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 space-y-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#5D6BB4]/25">
          <div>
            <div className="flex items-center gap-2 text-[#384375] text-xs font-medium">
              <ClipboardCheck className="w-4 h-4" />
              <span>Post-Operation &amp; Completed Event Documentation</span>
            </div>
            <h2 className="text-lg font-semibold text-[#262A34] mt-1">
              After-Review Reports ({eventReviews.length})
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Upload completed event pictures and file official after-action review reports for squad oversight.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={reviewSearch}
                onChange={(e) => setReviewSearch(e.target.value)}
                placeholder="Search after-review reports..."
                className="pl-9 pr-3 py-2 text-xs bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:border-[#384375] w-56"
              />
            </div>

            <button
              type="button"
              onClick={() => exportEventReviewsPdf(filteredReviews)}
              className="px-3.5 py-2 text-xs font-medium text-[#262A34] bg-white/90 border border-[#5D6BB4]/35 hover:bg-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#384375]" />
              <span>Export Reviews PDF</span>
            </button>

            {isEventManager && (
              <button
                type="button"
                onClick={() => openNewReviewModal()}
                className="px-3.5 py-2 bg-[#384375] hover:bg-[#2A335C] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Write After-Review Report</span>
              </button>
            )}
          </div>
        </div>

        {filteredReviews.length === 0 ? (
          <div className="py-12 text-center border border-dashed border-blue-200 rounded-xl bg-white/60">
            <ClipboardCheck className="w-9 h-9 text-blue-300 mx-auto" />
            <p className="text-sm font-medium text-slate-700 mt-2.5">
              {reviewSearch.trim()
                ? 'No after-review reports match your search'
                : 'No after-review reports filed yet'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Document completed squad events with post-event photographs, execution summary, and lessons learned.
            </p>
            {isEventManager && !reviewSearch.trim() && (
              <button
                type="button"
                onClick={() => openNewReviewModal()}
                className="mt-4 px-4 py-2 bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>File First After-Review Report</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredReviews.map((rev) => (
              <article
                key={rev.id}
                className="border border-blue-200 rounded-xl p-5 bg-white/85 hover:border-blue-400 transition-colors flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[#0F294D] leading-snug">
                        {rev.eventTitle}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                        <span className="font-mono tabular-nums text-blue-700 font-medium">
                          {rev.eventDate}
                        </span>
                        {rev.location && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3" />
                              {rev.location}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>Filed by {rev.authorName || 'Squad Command'}</span>
                      </div>
                    </div>

                    {isEventManager && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditReviewModal(rev)}
                          className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                          aria-label={`Edit review for ${rev.eventTitle}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteReview(rev.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                          aria-label={`Delete review for ${rev.eventTitle}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-100 rounded-lg p-3.5 space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F294D]">
                      Review Report
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                      {rev.reportSummary}
                    </p>
                  </div>

                  {rev.lessonsLearned && (
                    <div className="bg-blue-50/50 border border-blue-100 rounded-lg p-3.5 space-y-1.5">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-800">
                        Outcomes &amp; Lessons Learned
                      </p>
                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                        {rev.lessonsLearned}
                      </p>
                    </div>
                  )}

                  {rev.photos.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5 text-blue-700" />
                        <span>
                          Completed Event Pictures ({rev.photos.length})
                        </span>
                      </p>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {rev.photos.map((photoUrl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setLightbox({
                                title: rev.eventTitle,
                                photos: rev.photos,
                                index: idx,
                              })
                            }
                            className="group relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-100 hover:border-blue-500 cursor-pointer"
                          >
                            <img
                              src={photoUrl}
                              alt={`${rev.eventTitle} picture ${idx + 1}`}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Create Event Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-900">
                Schedule Squad Event
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Sector Bravo Readiness Exercise"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    required
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  required
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="Harbor Command Bay 3"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Coordinator
                  </label>
                  <select
                    value={coordinatorId}
                    onChange={(e) => setCoordinatorId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="">Assign to Me</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.rank} {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Standard">Standard</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              {isBudgetAdmin && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Estimated Budget (MVR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={estimatedBudgetMvr}
                    onChange={(e) => setEstimatedBudgetMvr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Briefing Notes
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Objectives and squad logistics..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer"
                >
                  {submitting ? 'Scheduling...' : 'Create Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Event Log Modal */}
      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-semibold text-slate-900">
                Edit Event Log
              </h3>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Event Title
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Time
                  </label>
                  <input
                    type="time"
                    required
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  required
                  value={editLocation}
                  onChange={(e) => setEditLocation(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Coordinator
                  </label>
                  <select
                    value={editCoordinatorId}
                    onChange={(e) => setEditCoordinatorId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="">Unassigned</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.rank} {m.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Priority
                  </label>
                  <select
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    <option value="Standard">Standard</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              {isBudgetAdmin && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Estimated Budget (MVR)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={editBudgetMvr}
                    onChange={(e) => setEditBudgetMvr(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Briefing Notes
                </label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#384375]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer"
                >
                  {submitting ? 'Saving...' : 'Save Event'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Write / Edit After-Review Report Modal */}
      {showReviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-semibold text-[#0F294D]">
                  {editingReview
                    ? 'Edit After-Review Report'
                    : 'Write Event After-Review Report'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Attach completed event pictures and write the post-event assessment.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReviewModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-4">
              {reviewError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{reviewError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Link Completed Event (Optional)
                </label>
                <select
                  value={reviewEventId}
                  onChange={(e) => handleSelectLinkedEvent(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                >
                  <option value="">
                    Custom / Unlisted Completed Event
                  </option>
                  {allEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.eventDate} — {ev.title} ({ev.location})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Completed Event Title
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    value={reviewEventTitle}
                    onChange={(e) => setReviewEventTitle(e.target.value)}
                    placeholder="Coastal Readiness Drill Q4"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Completion Date
                  </label>
                  <input
                    type="date"
                    required
                    value={reviewEventDate}
                    onChange={(e) => setReviewEventDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Location
                </label>
                <input
                  type="text"
                  value={reviewLocation}
                  onChange={(e) => setReviewLocation(e.target.value)}
                  placeholder="Harbor Sector Alpha"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  After-Review Report
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={4}
                  value={reviewSummary}
                  onChange={(e) => setReviewSummary(e.target.value)}
                  placeholder="Summarize event execution, attendance, budget performance, and operational outcomes..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Key Outcomes &amp; Lessons Learned (Optional)
                </label>
                <textarea
                  rows={2}
                  value={reviewLessons}
                  onChange={(e) => setReviewLessons(e.target.value)}
                  placeholder="Recommendations for future operations, logistics improvements, or follow-up actions..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* Completed Event Pictures Upload */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    Completed Event Pictures ({reviewPhotos.length}/8)
                  </label>
                  <label className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Upload Pictures</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleReviewPhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {reviewPhotos.length === 0 ? (
                  <p className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg p-4 text-center">
                    No pictures attached yet. Select up to 8 PNG, JPG, or WebP photos from the completed event.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {reviewPhotos.map((src, idx) => (
                      <div
                        key={idx}
                        className="relative aspect-square rounded-lg overflow-hidden border border-slate-200 bg-slate-50"
                      >
                        <img
                          src={src}
                          alt={`Completed event upload ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemovePhoto(idx)}
                          className="absolute top-1.5 right-1.5 p-1 bg-slate-900/75 hover:bg-red-600 text-white rounded-full cursor-pointer"
                          aria-label={`Remove picture ${idx + 1}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowReviewModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {reviewSubmitting
                    ? 'Saving Report...'
                    : editingReview
                    ? 'Update After-Review Report'
                    : 'Submit After-Review Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Photo Gallery Lightbox */}
      {lightbox && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-3xl w-full p-5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  {lightbox.title}
                </h3>
                <p className="text-xs text-slate-500 font-mono tabular-nums">
                  Picture {lightbox.index + 1} of {lightbox.photos.length}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative flex items-center justify-center bg-slate-950 rounded-xl overflow-hidden min-h-[300px]">
              <img
                src={lightbox.photos[lightbox.index]}
                alt={`${lightbox.title} full view`}
                className="max-h-[70vh] w-auto object-contain"
              />
              {lightbox.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              index:
                                (prev.index - 1 + prev.photos.length) %
                                prev.photos.length,
                            }
                          : null
                      )
                    }
                    className="absolute left-3 p-2 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow cursor-pointer"
                    aria-label="Previous photo"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox((prev) =>
                        prev
                          ? {
                              ...prev,
                              index: (prev.index + 1) % prev.photos.length,
                            }
                          : null
                      )
                    }
                    className="absolute right-3 p-2 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow cursor-pointer"
                    aria-label="Next photo"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Edit Event Estimated Budget Modal (Budget Officer & Leadership) */}
      {budgetEditTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-lg">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-semibold text-[#0F294D]">
                  Edit Event Estimated Budget
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {budgetEditTarget.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBudgetEditTarget(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {budgetEditError && (
              <p className="mt-3 text-xs text-red-600 bg-red-50 p-2.5 rounded-lg">
                {budgetEditError}
              </p>
            )}

            <form onSubmit={handleBudgetEditSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Estimated Budget (MVR)
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={budgetEditMvr}
                  onChange={(e) => setBudgetEditMvr(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBudgetEditTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save Event Budget'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
