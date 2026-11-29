import type { QuestionLog, StaffProfile, UnansweredQuestion } from '../types';
import type { ConversationTurn } from './qaConversation';

export type AnswerFeedbackKind = 'accurate' | 'incomplete';
export const FEEDBACK_PREFIX = 'qa-feedback-';
export interface AnswerFeedbackRecord {
  log: QuestionLog;
  queue?: UnansweredQuestion;
  logDeleted?: boolean;
  queueDeleted?: boolean;
}

// One immutable report per generated answer. Retrying a request reuses this ID.
export function buildAnswerFeedback(turn: ConversationTurn, staff: Pick<StaffProfile, 'name' | 'department'>, kind: AnswerFeedbackKind, note = '', now = new Date().toISOString()): AnswerFeedbackRecord {
  if (!turn.aiAnswer || !turn.answerId || !/^[a-zA-Z0-9_-]{1,100}$/.test(turn.answerId)) throw new Error('ไม่พบคำตอบที่ต้องการประเมิน กรุณาตอบใหม่อีกครั้ง');
  if (kind !== 'accurate' && kind !== 'incomplete') throw new Error('ประเภทความเห็นไม่ถูกต้อง');
  if (note.length > 1000) throw new Error('กรุณาระบุหมายเหตุไม่เกิน 1,000 ตัวอักษร');
  const answerText = [turn.aiAnswer.customerAnswer && `คำตอบสำหรับลูกค้า:\n${turn.aiAnswer.customerAnswer}`, turn.aiAnswer.staffAnswer && `ข้อมูลสำหรับพนักงาน:\n${turn.aiAnswer.staffAnswer}`].filter(Boolean).join('\n\n') || turn.aiAnswer.text;
  const id = `${FEEDBACK_PREFIX}${turn.answerId}`;
  const feedbackNote = note.trim();
  const log: QuestionLog = { id, timestamp: now, staffName: staff.name, department: staff.department, question: turn.question, answerSummary: answerText, category: 'ความคิดเห็นต่อคำตอบ AI', sourceDoc: turn.sourceIds.join(', '), found: turn.sourceIds.length > 0, feedback: kind, feedbackNote };
  return { log, ...(kind === 'incomplete' ? { queue: { id, timestamp: now, staffName: staff.name, department: staff.department, question: turn.question, status: 'pending' as const, answerText, feedbackNote, sourceIds: [...turn.sourceIds] } } : {}) };
}

export function feedbackRows(records: AnswerFeedbackRecord[], kind: 'log'): QuestionLog[];
export function feedbackRows(records: AnswerFeedbackRecord[], kind: 'queue'): UnansweredQuestion[];
export function feedbackRows(records: AnswerFeedbackRecord[], kind: 'log' | 'queue') {
  return records.filter(r => !r[`${kind}Deleted`] && r[kind]).map(r => r[kind]!);
}

// A reviewed answer replaces its automatic source-match history row, keeping
// usage counts stable. Deleted reviews must not resurrect that original row.
export function mergeAnswerFeedbackLogs(legacy: QuestionLog[], records: AnswerFeedbackRecord[]): QuestionLog[] {
  const reviewed = new Set(records.filter(r => r.log?.id?.startsWith(FEEDBACK_PREFIX)).map(r => `log-${r.log.id.slice(FEEDBACK_PREFIX.length)}`));
  return [...legacy.filter(log => !reviewed.has(log.id)), ...feedbackRows(records, 'log')];
}
