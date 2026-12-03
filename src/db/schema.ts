import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const squadMembers = pgTable('squad_members', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  rank: text('rank').notNull(),
  serviceNumber: text('service_number').notNull().unique(),
  designation: text('designation').notNull(),
  loginId: text('login_id').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  email: text('email'),
  firebaseUid: text('firebase_uid'),
  avatarImage: text('avatar_image'),
  status: text('status').notNull().default('Active'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const budgetAllocations = pgTable('budget_allocations', {
  id: serial('id').primaryKey(),
  category: text('category').notNull().unique(),
  threeMonthBudgetCents: integer('three_month_budget_cents').notNull(),
  monthlyBudgetCents: integer('monthly_budget_cents').notNull().default(0),
  allTimeBudgetCents: integer('all_time_budget_cents').notNull().default(0),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const expenses = pgTable('expenses', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id')
    .references(() => squadMembers.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  amountCents: integer('amount_cents').notNull(),
  expenseDate: text('expense_date').notNull(),
  description: text('description').notNull().default(''),
  receiptImage: text('receipt_image'),
  status: text('status').notNull().default('Pending'),
  reviewerId: integer('reviewer_id').references(() => squadMembers.id, {
    onDelete: 'set null',
  }),
  reviewNote: text('review_note'),
  reviewedAt: timestamp('reviewed_at'),
  isFlagged: boolean('is_flagged').notNull().default(false),
  flagReason: text('flag_reason'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const squadEvents = pgTable('squad_events', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  eventDate: text('event_date').notNull(),
  eventTime: text('event_time').notNull().default('09:00'),
  location: text('location').notNull(),
  coordinatorId: integer('coordinator_id').references(() => squadMembers.id, {
    onDelete: 'set null',
  }),
  estimatedBudgetCents: integer('estimated_budget_cents').notNull().default(0),
  description: text('description').notNull().default(''),
  priority: text('priority').notNull().default('Standard'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiAuditReports = pgTable('ai_audit_reports', {
  id: serial('id').primaryKey(),
  requestedById: integer('requested_by_id').references(() => squadMembers.id, {
    onDelete: 'set null',
  }),
  question: text('question'),
  riskLevel: text('risk_level').notNull(),
  executiveSummary: text('executive_summary').notNull(),
  anomaliesJson: text('anomalies_json').notNull(),
  recommendationsJson: text('recommendations_json').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const portalSettings = pgTable('portal_settings', {
  id: serial('id').primaryKey(),
  key: text('key').notNull().unique(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const staffLogs = pgTable('staff_logs', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id')
    .references(() => squadMembers.id, { onDelete: 'cascade' })
    .notNull(),
  authorId: integer('author_id').references(() => squadMembers.id, {
    onDelete: 'set null',
  }),
  logType: text('log_type').notNull().default('General'),
  title: text('title').notNull(),
  details: text('details').notNull(),
  logDate: text('log_date').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const eventReviewReports = pgTable('event_review_reports', {
  id: serial('id').primaryKey(),
  eventId: integer('event_id').references(() => squadEvents.id, {
    onDelete: 'set null',
  }),
  eventTitle: text('event_title').notNull(),
  eventDate: text('event_date').notNull(),
  location: text('location').notNull().default(''),
  reportSummary: text('report_summary').notNull(),
  lessonsLearned: text('lessons_learned').notNull().default(''),
  photosJson: text('photos_json').notNull().default('[]'),
  authorId: integer('author_id').references(() => squadMembers.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const regulations = pgTable('regulations', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull().default('Squadron Policy'),
  referenceCode: text('reference_code').notNull().default(''),
  effectiveDate: text('effective_date').notNull(),
  summary: text('summary').notNull(),
  documentName: text('document_name'),
  documentMimeType: text('document_mime_type'),
  documentData: text('document_data'),
  uploadedById: integer('uploaded_by_id').references(() => squadMembers.id, {
    onDelete: 'set null',
  }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const budgetContributions = pgTable('budget_contributions', {
  id: serial('id').primaryKey(),
  memberId: integer('member_id')
    .references(() => squadMembers.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull(),
  amountCents: integer('amount_cents').notNull(),
  contributionDate: text('contribution_date').notNull(),
  note: text('note').notNull().default(''),
  receiptImage: text('receipt_image'),
  status: text('status').notNull().default('Approved'),
  appliedToBudget: boolean('applied_to_budget').notNull().default(true),
  recordedById: integer('recorded_by_id').references(() => squadMembers.id, {
    onDelete: 'set null',
  }),
  reviewerId: integer('reviewer_id').references(() => squadMembers.id, {
    onDelete: 'set null',
  }),
  reviewNote: text('review_note'),
  reviewedAt: timestamp('reviewed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const squadMembersRelations = relations(squadMembers, ({ many }) => ({
  expenses: many(expenses, { relationName: 'memberExpenses' }),
  reviewedExpenses: many(expenses, { relationName: 'reviewedExpenses' }),
  budgetContributions: many(budgetContributions, {
    relationName: 'memberBudgetContributions',
  }),
  recordedBudgetContributions: many(budgetContributions, {
    relationName: 'recordedBudgetContributions',
  }),
  reviewedBudgetContributions: many(budgetContributions, {
    relationName: 'reviewedBudgetContributions',
  }),
  coordinatedEvents: many(squadEvents),
  staffLogs: many(staffLogs, { relationName: 'memberStaffLogs' }),
  authoredStaffLogs: many(staffLogs, { relationName: 'authoredStaffLogs' }),
  eventReviewReports: many(eventReviewReports),
  regulations: many(regulations),
}));

export const expensesRelations = relations(expenses, ({ one }) => ({
  member: one(squadMembers, {
    fields: [expenses.memberId],
    references: [squadMembers.id],
    relationName: 'memberExpenses',
  }),
  reviewer: one(squadMembers, {
    fields: [expenses.reviewerId],
    references: [squadMembers.id],
    relationName: 'reviewedExpenses',
  }),
}));

export const squadEventsRelations = relations(squadEvents, ({ one, many }) => ({
  coordinator: one(squadMembers, {
    fields: [squadEvents.coordinatorId],
    references: [squadMembers.id],
  }),
  reviewReports: many(eventReviewReports),
}));

export const staffLogsRelations = relations(staffLogs, ({ one }) => ({
  member: one(squadMembers, {
    fields: [staffLogs.memberId],
    references: [squadMembers.id],
    relationName: 'memberStaffLogs',
  }),
  author: one(squadMembers, {
    fields: [staffLogs.authorId],
    references: [squadMembers.id],
    relationName: 'authoredStaffLogs',
  }),
}));

export const eventReviewReportsRelations = relations(
  eventReviewReports,
  ({ one }) => ({
    event: one(squadEvents, {
      fields: [eventReviewReports.eventId],
      references: [squadEvents.id],
    }),
    author: one(squadMembers, {
      fields: [eventReviewReports.authorId],
      references: [squadMembers.id],
    }),
  })
);

export const regulationsRelations = relations(regulations, ({ one }) => ({
  uploadedBy: one(squadMembers, {
    fields: [regulations.uploadedById],
    references: [squadMembers.id],
  }),
}));

export const budgetContributionsRelations = relations(
  budgetContributions,
  ({ one }) => ({
    member: one(squadMembers, {
      fields: [budgetContributions.memberId],
      references: [squadMembers.id],
      relationName: 'memberBudgetContributions',
    }),
    recordedBy: one(squadMembers, {
      fields: [budgetContributions.recordedById],
      references: [squadMembers.id],
      relationName: 'recordedBudgetContributions',
    }),
    reviewer: one(squadMembers, {
      fields: [budgetContributions.reviewerId],
      references: [squadMembers.id],
      relationName: 'reviewedBudgetContributions',
    }),
  })
);
