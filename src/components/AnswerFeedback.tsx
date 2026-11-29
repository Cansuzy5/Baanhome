import React, { useRef, useState } from 'react';
import { Check, ThumbsUp, MessageSquareWarning } from 'lucide-react';
import type { ConversationTurn } from '../utils/qaConversation';
import type { AnswerFeedbackKind } from '../utils/answerFeedback';

export const AnswerFeedback: React.FC<{ turn: ConversationTurn; disabled: boolean; onSubmit: (kind: AnswerFeedbackKind, note: string) => Promise<void> }> = ({ turn, disabled, onSubmit }) => {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const submit = async (kind: AnswerFeedbackKind) => {
    if (lock.current || disabled || turn.feedback) return;
    lock.current = true; setSending(true); setError('');
    try { await onSubmit(kind, kind === 'incomplete' ? note : ''); setOpen(false); }
    catch { setError('บันทึกไม่สำเร็จ ยังไม่ได้ยืนยันการส่ง กรุณาลองอีกครั้ง'); }
    finally { lock.current = false; setSending(false); }
  };
  return <div className="mt-4 border-t border-[#e4e8df] pt-3 text-xs text-[#456448]">
    {turn.feedback ? <p role="status" className="flex items-center gap-1"><Check size={14} />{turn.feedback === 'accurate' ? 'บันทึกแล้ว: คำตอบตรงคำถาม' : 'ส่งให้ผู้ดูแลตรวจและอัปเดตคำตอบแล้ว'}</p> : <>
      <p className="mb-2">คำตอบนี้ช่วยตอบสิ่งที่ถามได้ครบไหม?</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={disabled || sending} onClick={() => void submit('accurate')} className="qa-copy-button inline-flex items-center gap-1 disabled:opacity-50"><ThumbsUp size={14} />ตอบตรงคำถามแล้ว</button>
        <button type="button" disabled={disabled || sending} aria-expanded={open} onClick={() => { setOpen(!open); setError(''); }} className="qa-copy-button inline-flex items-center gap-1 disabled:opacity-50"><MessageSquareWarning size={14} />ยังไม่ครบ / ไม่ตรงคำถาม</button>
      </div>
      {open && <div className="mt-3 space-y-2 rounded-xl bg-[#f4f1e9] p-3">
        <label className="block" htmlFor={`feedback-${turn.id}`}>ยังขาดข้อมูลอะไร หรืออยากให้ตอบอย่างไร? (ไม่บังคับ)</label>
        <textarea id={`feedback-${turn.id}`} maxLength={1000} disabled={sending} value={note} onChange={e => setNote(e.target.value)} placeholder="เช่น ยังไม่บอกว่าเลื่อนวันได้กี่วัน และใครเป็นผู้อนุมัติ" className="w-full rounded-lg border border-[#d6dfce] bg-white p-2 text-sm leading-6" rows={3} />
        <p className="text-[#788477]">ระบบจะส่งคำถาม คำตอบ AI และหมายเหตุนี้ให้ผู้ดูแลตรวจ</p>
        <button type="button" disabled={disabled || sending} onClick={() => void submit('incomplete')} className="rounded-lg bg-[#214b38] px-3 py-2 text-white disabled:opacity-50">{sending ? 'กำลังส่ง…' : 'ส่งให้ผู้ดูแลอัปเดต'}</button>
      </div>}
      {sending && !open && <p role="status" className="mt-2">กำลังบันทึก…</p>}
    </>}
    {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
  </div>;
};
