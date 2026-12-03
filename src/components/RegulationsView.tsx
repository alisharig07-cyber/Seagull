import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Download,
  Eye,
  FileText,
  Pencil,
  Plus,
  Scale,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  canManageRegulations,
  REGULATION_CATEGORIES,
  RegulationDTO,
} from '../shared/types';
import { compressImageFile } from '../lib/api';
import { exportRegulationsPdf } from '../lib/pdfExport';

interface RegulationsViewProps {
  regulations: RegulationDTO[];
  currentDesignation: string;
  onCreateRegulation: (payload: {
    title: string;
    category: string;
    referenceCode: string;
    effectiveDate: string;
    summary: string;
    documentName: string | null;
    documentData: string | null;
  }) => Promise<void>;
  onEditRegulation: (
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
  ) => Promise<void>;
  onDeleteRegulation: (id: number) => Promise<void>;
}

const ALLOWED_DOC_DATA_URL_RE =
  /^data:(application\/pdf|text\/plain|image\/(?:png|jpeg|jpg|webp));base64,[A-Za-z0-9+/=]+$/;

function dataUrlToBlob(dataUrl: string): Blob | null {
  if (!ALLOWED_DOC_DATA_URL_RE.test(dataUrl)) return null;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const b64 = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;]+);base64$/);
  const mimeType = mimeMatch?.[1] || 'application/octet-stream';

  const byteChars = atob(b64);
  const byteNumbers = new Uint8Array(byteChars.length);
  for (let i = 0; i < byteChars.length; i++) {
    byteNumbers[i] = byteChars.charCodeAt(i);
  }
  return new Blob([byteNumbers], { type: mimeType });
}

function decodeTextFromDataUrl(dataUrl: string): string {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return '';
  try {
    const byteChars = atob(dataUrl.slice(commaIdx + 1));
    const bytes = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      bytes[i] = byteChars.charCodeAt(i);
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    return 'Unable to decode text attachment.';
  }
}

function readRawFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read regulation file.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

function formatMimeLabel(mime: string | null): string {
  if (!mime) return 'Text Record';
  if (mime === 'application/pdf') return 'PDF Document';
  if (mime === 'text/plain') return 'Text Document';
  if (mime.startsWith('image/')) return 'Scanned Image';
  return 'Attachment';
}

export const RegulationsView: React.FC<RegulationsViewProps> = ({
  regulations,
  currentDesignation,
  onCreateRegulation,
  onEditRegulation,
  onDeleteRegulation,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  // Upload / Edit Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingTarget, setEditingTarget] = useState<RegulationDTO | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('Laws & Statutes');
  const [referenceCode, setReferenceCode] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [summary, setSummary] = useState('');
  const [documentName, setDocumentName] = useState<string | null>(null);
  const [documentData, setDocumentData] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Reader / Document Viewer Modal
  const [viewerItem, setViewerItem] = useState<RegulationDTO | null>(null);
  const [viewerBlobUrl, setViewerBlobUrl] = useState<string | null>(null);

  const isManager = canManageRegulations(currentDesignation);

  useEffect(() => {
    if (!viewerItem?.documentData) {
      setViewerBlobUrl(null);
      return;
    }
    const blob = dataUrlToBlob(viewerItem.documentData);
    if (!blob) {
      setViewerBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(blob);
    setViewerBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [viewerItem]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return regulations.filter((reg) => {
      if (categoryFilter !== 'All' && reg.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        reg.title.toLowerCase().includes(q) ||
        reg.referenceCode.toLowerCase().includes(q) ||
        reg.category.toLowerCase().includes(q) ||
        reg.summary.toLowerCase().includes(q) ||
        (reg.documentName || '').toLowerCase().includes(q)
      );
    });
  }, [regulations, search, categoryFilter]);

  const openCreateModal = () => {
    setEditingTarget(null);
    setTitle('');
    setCategory('Laws & Statutes');
    setReferenceCode('');
    setEffectiveDate(new Date().toISOString().slice(0, 10));
    setSummary('');
    setDocumentName(null);
    setDocumentData(null);
    setFormError(null);
    setShowModal(true);
  };

  const openEditModal = (reg: RegulationDTO) => {
    setEditingTarget(reg);
    setTitle(reg.title);
    setCategory(reg.category);
    setReferenceCode(reg.referenceCode);
    setEffectiveDate(reg.effectiveDate);
    setSummary(reg.summary);
    setDocumentName(reg.documentName);
    setDocumentData(reg.documentData);
    setFormError(null);
    setShowModal(true);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFormError(null);

    if (file.size > 6 * 1024 * 1024) {
      setFormError('Regulation document file must be 6 MB or smaller.');
      return;
    }

    try {
      let dataUrl: string;
      if (file.type.startsWith('image/')) {
        dataUrl = await compressImageFile(file, 1400, 0.85);
      } else if (
        file.type === 'application/pdf' ||
        file.type === 'text/plain' ||
        file.name.toLowerCase().endsWith('.pdf') ||
        file.name.toLowerCase().endsWith('.txt')
      ) {
        dataUrl = await readRawFileAsDataUrl(file);
        if (
          file.name.toLowerCase().endsWith('.txt') &&
          dataUrl.startsWith('data:;base64,')
        ) {
          dataUrl = dataUrl.replace('data:;base64,', 'data:text/plain;base64,');
        }
      } else {
        setFormError(
          'Supported formats: PDF, Plain Text (.txt), PNG, JPG, or WebP.'
        );
        return;
      }

      if (!ALLOWED_DOC_DATA_URL_RE.test(dataUrl)) {
        setFormError(
          'Unsupported or invalid file encoding. Please upload a valid PDF, TXT, or image file.'
        );
        return;
      }

      setDocumentName(file.name);
      setDocumentData(dataUrl);
    } catch (err: any) {
      setFormError(err?.message || 'Could not process attached file.');
    }
  };

  const handleClearAttachment = () => {
    setDocumentName(null);
    setDocumentData(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const payload = {
        title,
        category,
        referenceCode,
        effectiveDate,
        summary,
        documentName,
        documentData,
      };
      if (editingTarget) {
        await onEditRegulation(editingTarget.id, payload);
      } else {
        await onCreateRegulation(payload);
      }
      setShowModal(false);
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save regulation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDownloadDocument = (reg: RegulationDTO) => {
    if (!reg.documentData) return;
    const blob = dataUrlToBlob(reg.documentData);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = reg.documentName || `regulation-${reg.id}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      {/* Top Action & Filter Card */}
      <div className="seagull-camo-surface border border-[#5D6BB4]/35 rounded-xl p-6 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#5D6BB4]/25">
          <div>
            <div className="flex items-center gap-2 text-[#384375] text-xs font-medium">
              <Scale className="w-4 h-4" />
              <span>SEAGULL Legal &amp; Compliance Repository</span>
            </div>
            <h2 className="text-lg font-semibold text-[#262A34] mt-1">
              Laws &amp; Regulations ({regulations.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Central registry for applicable statutes, squadron policies, financial SORC rules, and operational directives.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportRegulationsPdf(filtered)}
              className="px-3.5 py-2 text-xs font-medium text-[#262A34] bg-[#E9EFFA] border border-[#5D6BB4]/35 hover:bg-[#DCE4F4] rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#384375]" />
              <span>Export Index PDF</span>
            </button>

            {isManager && (
              <button
                type="button"
                onClick={openCreateModal}
                className="px-3.5 py-2 bg-[#384375] hover:bg-[#2A335C] text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Upload Law / Regulation</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by law title, reference code, or keyword..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white/95 border border-[#5D6BB4]/35 rounded-lg focus:outline-none focus:border-[#384375]"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-2 text-sm border border-[#5D6BB4]/35 rounded-lg bg-white/95 focus:outline-none focus:border-[#384375]"
          >
            <option value="All">All Categories</option>
            {REGULATION_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Regulations Grid */}
      {filtered.length === 0 ? (
        <div className="seagull-camo-surface border border-blue-200 rounded-xl py-14 px-6 text-center shadow-xs">
          <Scale className="w-10 h-10 text-blue-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-800 mt-3">
            {search.trim() || categoryFilter !== 'All'
              ? 'No laws or regulations match your filter'
              : 'No laws or regulations uploaded yet'}
          </p>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            {isManager
              ? 'Upload PDF statutes, scanned directives, or written squadron policies to make them accessible to all personnel.'
              : 'Commanders, Deputy Commanders, and Team Leaders can upload relevant laws and regulations here.'}
          </p>
          {isManager && !search.trim() && categoryFilter === 'All' && (
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-4 px-4 py-2 bg-[#1D4ED8] hover:bg-blue-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Upload First Regulation</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((reg) => (
            <article
              key={reg.id}
              className="seagull-camo-surface border border-blue-200 hover:border-blue-400 rounded-xl p-5 transition-colors flex flex-col justify-between gap-4 shadow-xs"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-[#1D4ED8]">
                        {reg.category}
                      </span>
                      {reg.referenceCode && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-700 font-medium">
                            {reg.referenceCode}
                          </span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        Effective {reg.effectiveDate}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-[#0F294D] mt-1 leading-snug">
                      {reg.title}
                    </h3>
                  </div>

                  {isManager && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditModal(reg)}
                        className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md cursor-pointer"
                        aria-label={`Edit ${reg.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRegulation(reg.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md cursor-pointer"
                        aria-label={`Delete ${reg.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <p className="text-xs text-slate-600 leading-relaxed line-clamp-4 whitespace-pre-line">
                  {reg.summary}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs text-slate-500 min-w-0">
                  <span className="font-medium text-slate-700">
                    {formatMimeLabel(reg.documentMimeType)}
                  </span>
                  {reg.documentName && (
                    <span className="ml-1.5 font-mono text-slate-500 truncate">
                      ({reg.documentName})
                    </span>
                  )}
                  <span className="block text-[11px] text-slate-400 mt-0.5">
                    Uploaded by {reg.uploadedByName || 'Squad Command'}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setViewerItem(reg)}
                    className="px-3 py-1.5 text-xs font-medium text-[#262A34] bg-[#E9EFFA] hover:bg-[#DCE4F4] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#384375]" />
                    <span>Read</span>
                  </button>
                  {reg.documentData && (
                    <button
                      type="button"
                      onClick={() => handleDownloadDocument(reg)}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-[#384375] hover:bg-[#2A335C] rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Upload / Edit Regulation Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-6 shadow-xl my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-lg font-semibold text-[#0F294D]">
                  {editingTarget
                    ? 'Edit Law / Regulation'
                    : 'Upload Law or Regulation'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Attach a PDF, text document, or scanned image and record key legal provisions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Title of Law or Regulation
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="SORC Financial Procurement & Oversight Act"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-blue-600"
                  >
                    {REGULATION_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Reference Code
                  </label>
                  <input
                    type="text"
                    value={referenceCode}
                    onChange={(e) => setReferenceCode(e.target.value)}
                    placeholder="REG-2026-01"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Effective Date
                  </label>
                  <input
                    type="date"
                    required
                    value={effectiveDate}
                    onChange={(e) => setEffectiveDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Summary &amp; Applicable Clauses
                </label>
                <textarea
                  rows={4}
                  required
                  minLength={4}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Describe the governing rules, compliance thresholds, and squadron obligations..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-slate-700">
                    Regulation Document File (Optional — PDF, TXT, or Image)
                  </label>
                  <label className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{documentData ? 'Replace File' : 'Choose File'}</span>
                    <input
                      type="file"
                      accept=".pdf,.txt,image/png,image/jpeg,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                {documentData ? (
                  <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-blue-50/70 border border-blue-200 rounded-lg text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <FileText className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                      <span className="font-mono text-[#0F294D] truncate">
                        {documentName || 'Attached regulation document'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleClearAttachment}
                      className="text-red-600 hover:text-red-700 font-medium shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg p-3 text-center">
                    No file attached (max 6 MB PDF, TXT, PNG, JPG, or WebP).
                  </p>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-lg cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {submitting
                    ? 'Saving...'
                    : editingTarget
                    ? 'Update Regulation'
                    : 'Publish Regulation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Regulation Reader & Document Preview Modal */}
      {viewerItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl p-6 shadow-2xl my-6 space-y-4">
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <BookOpen className="w-3.5 h-3.5 text-[#1D4ED8]" />
                  <span className="font-semibold text-[#1D4ED8]">
                    {viewerItem.category}
                  </span>
                  {viewerItem.referenceCode && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-700">
                        {viewerItem.referenceCode}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    Effective {viewerItem.effectiveDate}
                  </span>
                </div>
                <h3 className="text-lg font-semibold text-[#0F294D] mt-1">
                  {viewerItem.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {viewerItem.documentData && (
                  <button
                    type="button"
                    onClick={() => handleDownloadDocument(viewerItem)}
                    className="px-3 py-1.5 text-xs font-medium text-white bg-[#1D4ED8] hover:bg-blue-800 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewerItem(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F294D]">
                Summary &amp; Applicable Provisions
              </p>
              <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {viewerItem.summary}
              </p>
            </div>

            {viewerItem.documentData && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-600">
                  Attached File:{' '}
                  <span className="font-mono text-slate-800">
                    {viewerItem.documentName || 'Regulation Document'}
                  </span>
                </p>

                {viewerItem.documentMimeType === 'application/pdf' &&
                  viewerBlobUrl && (
                    <iframe
                      src={viewerBlobUrl}
                      title={viewerItem.title}
                      className="w-full h-[55vh] rounded-xl border border-slate-200 bg-slate-100"
                    />
                  )}

                {viewerItem.documentMimeType?.startsWith('image/') &&
                  viewerBlobUrl && (
                    <img
                      src={viewerBlobUrl}
                      alt={viewerItem.title}
                      className="w-full max-h-[60vh] object-contain rounded-xl border border-slate-200 bg-slate-50"
                    />
                  )}

                {viewerItem.documentMimeType === 'text/plain' && (
                  <pre className="w-full max-h-[50vh] overflow-auto p-4 rounded-xl border border-slate-200 bg-slate-900 text-slate-100 text-xs font-mono whitespace-pre-wrap">
                    {decodeTextFromDataUrl(viewerItem.documentData)}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
