import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DashboardSummaryDTO,
  EventReviewReportDTO,
  ExpenseDTO,
  RegulationDTO,
  SquadEventDTO,
  SquadMemberDTO,
  StaffLogDTO,
} from '../shared/types';
import { formatCurrency } from './api';

const NAVY: [number, number, number] = [15, 41, 77]; // #0F294D
const BLUE: [number, number, number] = [29, 78, 216]; // #1D4ED8
const LIGHT_BLUE: [number, number, number] = [239, 246, 255]; // #EFF6FF
const SLATE_TEXT: [number, number, number] = [51, 65, 85];

function addHeaderBanner(doc: jsPDF, title: string, subtitle: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setFillColor(...BLUE);
  doc.rect(0, 24, pageWidth, 2.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('SEAGULL', 14, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(title, 14, 18);

  doc.setFontSize(8);
  doc.setTextColor(219, 234, 254);
  doc.text(subtitle, pageWidth - 14, 11, { align: 'right' });
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - 14, 18, {
    align: 'right',
  });
}

function addSectionTitle(doc: jsPDF, y: number, title: string): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  if (y > pageHeight - 30) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text(title, 14, y);
  return y + 4;
}

function addPageFooters(doc: jsPDF) {
  const pageCount = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `SEAGULL Squad Budget & Personnel Portal — Page ${i} of ${pageCount}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }
}

export function exportCompleteLogsPdf(params: {
  summary: DashboardSummaryDTO;
  expenses: ExpenseDTO[];
  events: SquadEventDTO[];
  members: SquadMemberDTO[];
  staffLogs: StaffLogDTO[];
  eventReviews?: EventReviewReportDTO[];
  regulations?: RegulationDTO[];
  includeStaffLogs?: boolean;
}) {
  const {
    summary,
    expenses,
    events,
    members,
    staffLogs,
    eventReviews = [],
    regulations = [],
    includeStaffLogs = false,
  } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  addHeaderBanner(
    doc,
    'Complete Portal Logs & 3-Month Financial Report',
    `Window: ${summary.windowLabel}`
  );

  let y = 34;
  y = addSectionTitle(
    doc,
    y,
    '1. All-Time, 3-Month & Monthly Budget Allocation Overview (MVR)'
  );

  autoTable(doc, {
    startY: y,
    head: [
      [
        'Budget Scope',
        'Allocated Budget (MVR)',
        'Approved Spent (MVR)',
        'Pending Review (MVR)',
        'Remaining (MVR)',
      ],
    ],
    body: [
      [
        'All-Time Total Budget',
        formatCurrency(summary.totalAllocatedAllTimeCents),
        formatCurrency(summary.totalApprovedAllTimeCents),
        formatCurrency(summary.totalPendingAllTimeCents),
        formatCurrency(summary.remainingAllTimeCents),
      ],
      [
        `3-Month Squad Budget (${summary.windowLabel})`,
        formatCurrency(summary.totalAllocatedThreeMonthCents),
        formatCurrency(summary.totalApprovedThreeMonthCents),
        formatCurrency(summary.totalPendingThreeMonthCents),
        formatCurrency(summary.remainingThreeMonthCents),
      ],
      [
        `Monthly Total Budget (${summary.currentMonthLabel})`,
        formatCurrency(summary.totalAllocatedMonthlyCents),
        formatCurrency(summary.totalApprovedCurrentMonthCents),
        formatCurrency(summary.totalPendingCurrentMonthCents),
        formatCurrency(summary.remainingMonthlyCents),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8, textColor: SLATE_TEXT, cellPadding: 2.5 },
  });

  y = ((doc as any).lastAutoTable?.finalY ?? y) + 6;

  autoTable(doc, {
    startY: y,
    head: [
      [
        'Category',
        'Monthly Budget',
        '3-Mo Allocated',
        'All-Time Budget',
        '3-Mo Approved Spent',
        '3-Mo Pending',
        '3-Mo Remaining',
        '3-Mo Share %',
      ],
    ],
    body: summary.pieChartSlices.map((s) => [
      s.category,
      formatCurrency(s.monthlyBudgetCents),
      formatCurrency(s.allocatedCents),
      formatCurrency(s.allTimeBudgetCents),
      formatCurrency(s.spentCents),
      formatCurrency(s.pendingCents),
      formatCurrency(s.remainingCents),
      `${s.sharePercent}%`,
    ]),
    foot: [
      [
        'TOTAL',
        formatCurrency(summary.totalAllocatedMonthlyCents),
        formatCurrency(summary.totalAllocatedThreeMonthCents),
        formatCurrency(summary.totalAllocatedAllTimeCents),
        formatCurrency(summary.totalApprovedThreeMonthCents),
        formatCurrency(summary.totalPendingThreeMonthCents),
        formatCurrency(summary.remainingThreeMonthCents),
        '100%',
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: BLUE, textColor: 255, fontSize: 8 },
    footStyles: { fillColor: LIGHT_BLUE, textColor: NAVY, fontStyle: 'bold', fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2.2 },
  });

  y = ((doc as any).lastAutoTable?.finalY ?? y) + 10;
  y = addSectionTitle(doc, y, `2. Expense Ledger Logs (${expenses.length} Records)`);

  autoTable(doc, {
    startY: y,
    head: [
      [
        'ID',
        'Date',
        'Title & Justification Notes',
        'Category',
        'Amount (MVR)',
        'Submitted By',
        'Status',
        'Reviewer & Oversight Note',
        'Receipt',
      ],
    ],
    body:
      expenses.length > 0
        ? expenses.map((e) => [
            `#${e.id}`,
            e.expenseDate,
            e.description ? `${e.title}\n${e.description}` : e.title,
            e.category,
            formatCurrency(e.amountCents),
            `${e.memberRank} ${e.memberName}\n(${e.memberServiceNumber} · ${e.memberDesignation})`,
            e.status,
            e.reviewerName
              ? `${e.reviewerName}${e.reviewNote ? `\nNote: ${e.reviewNote}` : ''}`
              : e.reviewNote || '—',
            e.receiptImage ? 'Attached' : 'None',
          ])
        : [['—', '—', 'No expense logs recorded', '—', '—', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: BLUE, textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 12 },
      1: { cellWidth: 22 },
      2: { cellWidth: 55 },
      3: { cellWidth: 24 },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 42 },
      6: { cellWidth: 20 },
      7: { cellWidth: 48 },
      8: { cellWidth: 18 },
    },
  });

  if (includeStaffLogs) {
    y = ((doc as any).lastAutoTable?.finalY ?? y) + 10;
    y = addSectionTitle(
      doc,
      y,
      `3. Staff Roster & Personnel Logbook Entries (${members.length} Staff · ${staffLogs.length} Logs)`
    );

    autoTable(doc, {
      startY: y,
      head: [
        [
          'Date',
          'Staff Member',
          'Service No',
          'Log Type',
          'Entry Title & Full Details',
          'Recorded By',
        ],
      ],
      body:
        staffLogs.length > 0
          ? staffLogs.map((l) => [
              l.logDate,
              `${l.memberRank} ${l.memberName}`,
              l.memberServiceNumber,
              l.logType,
              `${l.title}\n${l.details}`,
              l.authorName || 'System',
            ])
          : [['—', '—', '—', '—', 'No staff logbook entries recorded yet', '—']],
      theme: 'striped',
      headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
      styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2, overflow: 'linebreak' },
    });
  }

  y = ((doc as any).lastAutoTable?.finalY ?? y) + 10;
  y = addSectionTitle(doc, y, `4. Squad Event Logs (${events.length} Scheduled)`);

  autoTable(doc, {
    startY: y,
    head: [
      [
        'Date & Time',
        'Event Title & Briefing Notes',
        'Location',
        'Priority',
        'Coordinator',
        'Est. Budget (MVR)',
      ],
    ],
    body:
      events.length > 0
        ? events.map((ev) => [
            `${ev.eventDate} ${ev.eventTime}`,
            ev.description ? `${ev.title}\n${ev.description}` : ev.title,
            ev.location,
            ev.priority,
            ev.coordinatorName || 'Unassigned',
            formatCurrency(ev.estimatedBudgetCents),
          ])
        : [['—', 'No upcoming events scheduled', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: BLUE, textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2, overflow: 'linebreak' },
  });

  y = ((doc as any).lastAutoTable?.finalY ?? y) + 10;
  y = addSectionTitle(
    doc,
    y,
    `5. Event After-Review Reports (${eventReviews.length} Reports)`
  );

  autoTable(doc, {
    startY: y,
    head: [
      [
        'Event Date',
        'Event Title & Location',
        'After-Review Report Summary',
        'Lessons Learned / Outcomes',
        'Pictures',
        'Author',
      ],
    ],
    body:
      eventReviews.length > 0
        ? eventReviews.map((r) => [
            r.eventDate,
            r.location ? `${r.eventTitle}\n${r.location}` : r.eventTitle,
            r.reportSummary,
            r.lessonsLearned || '—',
            `${r.photos.length} Photo(s)`,
            r.authorName || 'Squad Command',
          ])
        : [['—', 'No after-review reports filed', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2, overflow: 'linebreak' },
  });

  y = ((doc as any).lastAutoTable?.finalY ?? y) + 10;
  y = addSectionTitle(
    doc,
    y,
    `6. Laws & Regulations Registry (${regulations.length} Documents)`
  );

  autoTable(doc, {
    startY: y,
    head: [
      [
        'Effective Date',
        'Ref Code',
        'Title & Category',
        'Summary / Clauses',
        'Attachment',
        'Uploaded By',
      ],
    ],
    body:
      regulations.length > 0
        ? regulations.map((reg) => [
            reg.effectiveDate,
            reg.referenceCode || '—',
            `${reg.title}\n(${reg.category})`,
            reg.summary,
            reg.documentName || 'Text Record',
            reg.uploadedByName || 'Squad Command',
          ])
        : [['—', '—', 'No laws or regulations uploaded', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: BLUE, textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2, overflow: 'linebreak' },
  });

  addPageFooters(doc);
  doc.save(`seagull-all-logs-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportExpensesLogsPdf(expenses: ExpenseDTO[], filterLabel = 'All') {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    'Expense & Oversight Log Report',
    `Filter: ${filterLabel} · ${expenses.length} Entries`
  );

  autoTable(doc, {
    startY: 32,
    head: [
      [
        'ID',
        'Date',
        'Title & Justification Notes',
        'Category',
        'Amount (MVR)',
        'Submitted By',
        'Status',
        'Reviewer & Review Note',
        'Receipt',
      ],
    ],
    body:
      expenses.length > 0
        ? expenses.map((e) => [
            `#${e.id}`,
            e.expenseDate,
            e.description ? `${e.title}\n${e.description}` : e.title,
            e.category,
            formatCurrency(e.amountCents),
            `${e.memberRank} ${e.memberName}\n${e.memberServiceNumber} · ${e.memberDesignation}`,
            e.status,
            e.reviewerName
              ? `${e.reviewerName}${e.reviewNote ? `\nNote: ${e.reviewNote}` : ''}`
              : e.reviewNote || '—',
            e.receiptImage ? 'Attached' : 'None',
          ])
        : [['—', '—', 'No matching expense logs', '—', '—', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2.2, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 12 },
      1: { cellWidth: 22 },
      2: { cellWidth: 55 },
      3: { cellWidth: 24 },
      4: { cellWidth: 28, halign: 'right' },
      5: { cellWidth: 42 },
      6: { cellWidth: 20 },
      7: { cellWidth: 48 },
      8: { cellWidth: 18 },
    },
  });

  addPageFooters(doc);
  doc.save(`seagull-expense-logs-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportAllStaffAndLogsPdf(
  members: SquadMemberDTO[],
  staffLogs: StaffLogDTO[],
  includeLeaveStatus = false,
  includeStaffLogs = false,
  includeBudgetMetrics = false
) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    includeStaffLogs
      ? 'Squad Staff Roster & Personnel Logbook'
      : 'Squad Staff Roster',
    includeStaffLogs
      ? `${members.length} Personnel · ${staffLogs.length} Log Entries`
      : `${members.length} Personnel`
  );

  let y = 34;
  y = addSectionTitle(doc, y, '1. Squad Personnel Roster');

  const headRow: string[] = ['Service No', 'Rank & Name', 'Designation'];
  if (includeLeaveStatus) headRow.push('Leave / Status');
  headRow.push('Login ID', 'Email');
  if (includeBudgetMetrics) headRow.push('Approved Spend (MVR)', 'Pending');

  autoTable(doc, {
    startY: y,
    head: [headRow],
    body: members.map((m) => {
      const row: string[] = [
        m.serviceNumber,
        `${m.rank} ${m.name}`,
        m.designation,
      ];
      if (includeLeaveStatus) row.push(m.status);
      row.push(m.loginId, m.email || '—');
      if (includeBudgetMetrics) {
        row.push(formatCurrency(m.totalApprovedCents), String(m.pendingCount));
      }
      return row;
    }),
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2.2 },
  });

  if (includeStaffLogs) {
    y = ((doc as any).lastAutoTable?.finalY ?? y) + 10;
    y = addSectionTitle(doc, y, '2. All Staff Logbook Entries');

    autoTable(doc, {
      startY: y,
      head: [
        [
          'Log ID',
          'Date',
          'Staff Member',
          'Service No',
          'Type',
          'Title & Details',
          'Recorded By',
        ],
      ],
      body:
        staffLogs.length > 0
          ? staffLogs.map((l) => [
              `#${l.id}`,
              l.logDate,
              `${l.memberRank} ${l.memberName}`,
              l.memberServiceNumber,
              l.logType,
              `${l.title}\n${l.details}`,
              l.authorName || 'System',
            ])
          : [['—', '—', '—', '—', '—', 'No staff log entries recorded', '—']],
      theme: 'striped',
      headStyles: { fillColor: BLUE, textColor: 255, fontSize: 8 },
      styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2.2, overflow: 'linebreak' },
    });
  }

  addPageFooters(doc);
  doc.save(`seagull-staff-roster-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportStaffMemberDetailPdf(
  member: SquadMemberDTO,
  memberLogs: StaffLogDTO[],
  memberExpenses: ExpenseDTO[],
  includeLeaveStatus = false,
  includeStaffLogs = false,
  includeExpenses = false
) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    `Personnel Dossier — ${member.rank} ${member.name}`,
    `Service No: ${member.serviceNumber}`
  );

  let y = 34;
  y = addSectionTitle(doc, y, '1. Personnel Profile Summary');

  const summaryBody: string[][] = [
    ['Full Name', member.name, 'Rank', member.rank],
    ['Service Number', member.serviceNumber, 'Designation', member.designation],
    ...(includeLeaveStatus
      ? [['Leave / Status', member.status, 'Portal Login ID', member.loginId]]
      : [['Portal Login ID', member.loginId, 'Credentials', member.hasPassword ? 'Active' : 'Not Set']]),
    ...(includeLeaveStatus
      ? [['Email', member.email || 'Not linked', 'Credentials', member.hasPassword ? 'Active' : 'Not Set']]
      : [['Email', member.email || 'Not linked', 'Service Number', member.serviceNumber]]),
  ];
  if (includeExpenses) {
    summaryBody.push([
      'Approved Spend',
      formatCurrency(member.totalApprovedCents),
      'Pending Requests',
      String(member.pendingCount),
    ]);
  }

  autoTable(doc, {
    startY: y,
    body: summaryBody,
    theme: 'grid',
    styles: { fontSize: 8.5, textColor: SLATE_TEXT, cellPadding: 2.5 },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: LIGHT_BLUE, textColor: NAVY, cellWidth: 34 },
      1: { cellWidth: 57 },
      2: { fontStyle: 'bold', fillColor: LIGHT_BLUE, textColor: NAVY, cellWidth: 34 },
      3: { cellWidth: 57 },
    },
  });

  if (includeStaffLogs) {
    y = ((doc as any).lastAutoTable?.finalY ?? y) + 10;
    y = addSectionTitle(doc, y, `2. Staff Log Entries (${memberLogs.length})`);

    autoTable(doc, {
      startY: y,
      head: [['Date', 'Type', 'Title & Details', 'Recorded By']],
      body:
        memberLogs.length > 0
          ? memberLogs.map((l) => [
              l.logDate,
              l.logType,
              `${l.title}\n${l.details}`,
              l.authorName || 'System',
            ])
          : [['—', '—', 'No staff log entries recorded for this member', '—']],
      theme: 'striped',
      headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
      styles: { fontSize: 8, textColor: SLATE_TEXT, cellPadding: 2.2, overflow: 'linebreak' },
    });
  }

  if (includeExpenses) {
    y = ((doc as any).lastAutoTable?.finalY ?? y) + 10;
    y = addSectionTitle(doc, y, `3. Member Expense Logs (${memberExpenses.length})`);

    autoTable(doc, {
      startY: y,
      head: [['Date', 'Expense & Notes', 'Category', 'Amount (MVR)', 'Status']],
      body:
        memberExpenses.length > 0
          ? memberExpenses.map((e) => [
              e.expenseDate,
              e.description ? `${e.title}\n${e.description}` : e.title,
              e.category,
              formatCurrency(e.amountCents),
              e.status,
            ])
          : [['—', 'No expense logs submitted by this member', '—', '—', '—']],
      theme: 'striped',
      headStyles: { fillColor: BLUE, textColor: 255, fontSize: 8 },
      styles: { fontSize: 8, textColor: SLATE_TEXT, cellPadding: 2.2, overflow: 'linebreak' },
    });
  }

  addPageFooters(doc);
  doc.save(
    `seagull-staff-${member.serviceNumber.toLowerCase()}-${new Date()
      .toISOString()
      .slice(0, 10)}.pdf`
  );
}

export function exportEventsPdf(events: SquadEventDTO[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    'Squad Events & Briefings Log',
    `${events.length} Scheduled Events`
  );

  autoTable(doc, {
    startY: 32,
    head: [
      [
        'ID',
        'Date & Time',
        'Event Title & Notes',
        'Location',
        'Priority',
        'Coordinator',
        'Est. Budget (MVR)',
      ],
    ],
    body:
      events.length > 0
        ? events.map((ev) => [
            `#${ev.id}`,
            `${ev.eventDate} · ${ev.eventTime}`,
            ev.description ? `${ev.title}\n${ev.description}` : ev.title,
            ev.location,
            ev.priority,
            ev.coordinatorName || 'Unassigned',
            formatCurrency(ev.estimatedBudgetCents),
          ])
        : [['—', '—', 'No upcoming squad events', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
    styles: { fontSize: 8, textColor: SLATE_TEXT, cellPadding: 2.2, overflow: 'linebreak' },
  });

  addPageFooters(doc);
  doc.save(`seagull-events-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportEventReviewsPdf(reviews: EventReviewReportDTO[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    'Completed Events — After-Review Reports',
    `${reviews.length} Filed Reports`
  );

  autoTable(doc, {
    startY: 32,
    head: [
      [
        'ID',
        'Event Date',
        'Event Title & Location',
        'After-Review Report',
        'Lessons Learned / Outcomes',
        'Pictures',
        'Filed By',
      ],
    ],
    body:
      reviews.length > 0
        ? reviews.map((r) => [
            `#${r.id}`,
            r.eventDate,
            r.location ? `${r.eventTitle}\n${r.location}` : r.eventTitle,
            r.reportSummary,
            r.lessonsLearned || '—',
            `${r.photos.length} Photo(s)`,
            r.authorName || 'Squad Command',
          ])
        : [['—', '—', 'No after-review reports filed', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2.2, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 12 },
      1: { cellWidth: 24 },
      2: { cellWidth: 46 },
      3: { cellWidth: 82 },
      4: { cellWidth: 58 },
      5: { cellWidth: 20 },
      6: { cellWidth: 28 },
    },
  });

  addPageFooters(doc);
  doc.save(`seagull-after-reviews-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportRegulationsPdf(regulations: RegulationDTO[]) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    'Squad Laws & Regulations Registry',
    `${regulations.length} Documents`
  );

  autoTable(doc, {
    startY: 32,
    head: [
      [
        'ID',
        'Effective Date',
        'Reference Code',
        'Title',
        'Category',
        'Summary / Clauses',
        'Attachment',
        'Uploaded By',
      ],
    ],
    body:
      regulations.length > 0
        ? regulations.map((reg) => [
            `#${reg.id}`,
            reg.effectiveDate,
            reg.referenceCode || '—',
            reg.title,
            reg.category,
            reg.summary,
            reg.documentName || 'Text Record',
            reg.uploadedByName || 'Squad Command',
          ])
        : [['—', '—', '—', 'No regulations uploaded', '—', '—', '—', '—']],
    theme: 'striped',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8 },
    styles: { fontSize: 7.5, textColor: SLATE_TEXT, cellPadding: 2.2, overflow: 'linebreak' },
    columnStyles: {
      0: { cellWidth: 12 },
      1: { cellWidth: 24 },
      2: { cellWidth: 28 },
      3: { cellWidth: 48 },
      4: { cellWidth: 32 },
      5: { cellWidth: 74 },
      6: { cellWidth: 28 },
      7: { cellWidth: 26 },
    },
  });

  addPageFooters(doc);
  doc.save(`seagull-regulations-${new Date().toISOString().slice(0, 10)}.pdf`);
}

export function exportStaffLeavePdf(members: SquadMemberDTO[]) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  addHeaderBanner(
    doc,
    'Staff Leave Details & Duty Availability',
    `${members.length} Personnel`
  );

  autoTable(doc, {
    startY: 32,
    head: [['Service No', 'Rank & Name', 'Designation', 'Leave / Duty Status']],
    body:
      members.length > 0
        ? members.map((m) => [
            m.serviceNumber,
            `${m.rank} ${m.name}`,
            m.designation,
            m.status,
          ])
        : [['—', 'No personnel records', '—', '—']],
    theme: 'grid',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8.5 },
    styles: { fontSize: 8, textColor: SLATE_TEXT, cellPadding: 2.5 },
  });

  addPageFooters(doc);
  doc.save(`seagull-staff-leave-${new Date().toISOString().slice(0, 10)}.pdf`);
}
