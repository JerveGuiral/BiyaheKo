/**
 * Overcharge report lifecycle (plan §5.2). Draft and Queued live only on the device;
 * the server starts at Submitted.
 */
export const REPORT_STATUSES = [
  'draft',
  'queued',
  'submitted',
  'auto_checked',
  'in_review',
  'forwarded_to_lgu',
  'action_taken',
  'no_action',
  'rejected',
  'merged',
] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const REPORT_TRANSITIONS: Record<ReportStatus, readonly ReportStatus[]> = {
  draft: ['queued', 'submitted'],
  queued: ['submitted'],
  submitted: ['auto_checked'],
  auto_checked: ['rejected', 'merged', 'in_review'],
  in_review: ['rejected', 'forwarded_to_lgu'],
  forwarded_to_lgu: ['action_taken', 'no_action'],
  action_taken: [],
  no_action: [],
  rejected: [],
  merged: [],
};

export function canTransition(from: ReportStatus, to: ReportStatus): boolean {
  return REPORT_TRANSITIONS[from].includes(to);
}

export function isFinal(status: ReportStatus): boolean {
  return REPORT_TRANSITIONS[status].length === 0;
}

/** Who may move a report into each status. */
export const TRANSITION_ACTOR: Partial<Record<ReportStatus, 'system' | 'moderator' | 'lgu_officer'>> = {
  queued: 'system',
  submitted: 'system',
  auto_checked: 'system',
  merged: 'system',
  in_review: 'system',
  forwarded_to_lgu: 'moderator',
  rejected: 'moderator',
  action_taken: 'lgu_officer',
  no_action: 'lgu_officer',
};
