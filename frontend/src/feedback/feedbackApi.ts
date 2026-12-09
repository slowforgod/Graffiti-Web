import { apiFetch } from '../api/client';

// "피드백 to 기획자" (17-feedback, D-64). The server keeps the ids (FeedbackCatalog.java); the wording lives here.
// A new question or choice is a new entry in both places. Ids are never reused for another meaning.

export interface FeedbackChoice {
  id: string;
  label: string;
  // The choice that takes the sender's own words ("다른 의견").
  takesWords?: boolean;
}

export interface FeedbackQuestion {
  id: string;
  title: string;
  choices: FeedbackChoice[];
}

export const OTHER = 'other';

export const WHY_NO_DOODLE: FeedbackQuestion = {
  id: 'why-no-doodle',
  title: '낙서를 안 하게 되는 이유가 있다면?',
  choices: [
    { id: 'no-need', label: '딱히 낙서를 할 필요를 못 느낌' },
    { id: 'too-many-eyes', label: '익명이라도 너무 많은 사람들이 봐서 부담스러움' },
    { id: OTHER, label: '다른 의견', takesWords: true },
  ],
};

export const QUESTIONS: FeedbackQuestion[] = [WHY_NO_DOODLE];

// Same as graffiti.feedback.other-max-length. maxLength counts UTF-16 units, never more than the server's
// character count, so a text the box takes is never refused as too long.
export const OTHER_MAX_LENGTH = 500;

export interface FeedbackAnswer {
  question: string;
  choices: string[];
  other?: string;
}

// Anyone may send, signed in or not; nothing about the sender is kept but whether they were signed in.
export function sendFeedback(answer: FeedbackAnswer): Promise<{ id: string }> {
  return apiFetch('/api/feedback', { method: 'POST', body: JSON.stringify(answer) });
}

// Admin view (API.md §4): every answer, newest first, and how often each choice was ticked.
export interface FeedbackItem {
  id: string;
  question: string;
  choices: string[];
  other: string | null;
  signedIn: boolean;
  createdAt: string;
}

export interface FeedbackPage {
  items: FeedbackItem[];
  total: number;
  counts: Record<string, Record<string, number>>;
}

export function fetchFeedback(page = 0, size = 50): Promise<FeedbackPage> {
  return apiFetch(`/api/admin/feedback?page=${page}&size=${size}`);
}

export function questionTitle(question: string): string {
  return QUESTIONS.find((q) => q.id === question)?.title ?? question;
}

export function choiceLabel(question: string, choice: string): string {
  return QUESTIONS.find((q) => q.id === question)?.choices.find((c) => c.id === choice)?.label ?? choice;
}
