import { apiFetch } from '../api/client';

// "피드백 to 기획자" (17-feedback, D-66). The server keeps the ids (FeedbackCatalog.java); the wording lives here.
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

// In the order shown. Several choices may be ticked in each; a question left blank is not sent.
export const QUESTIONS: FeedbackQuestion[] = [
  {
    id: 'why-no-doodle',
    title: '낙서를 안 하게 되는 이유가 있다면?',
    choices: [
      { id: 'no-topic', label: '뭘 그려야 할지 모르겠음 (주제가 없음)' },
      { id: 'embarrassed', label: '그림 실력이 없어서 올리기 민망함' },
      { id: 'tools-hard', label: '그리기 도구가 불편함' },
      {
        id: 'too-many-eyes',
        label: '익명이라도 많은 사람들이 보는 게 부담스러움',
      },
      { id: 'more-fun-watching', label: '남의 낙서 구경하는 게 더 재밌음' },
      { id: 'no-need', label: '딱히 낙서를 할 필요를 못 느낌' },
      { id: OTHER, label: '다른 의견', takesWords: true },
    ],
  },
  {
    id: 'what-would-help',
    title: '무엇이 있으면 낙서해 볼 것 같나요?',
    choices: [
      { id: 'balance-game', label: '밸런스게임' },
      { id: 'with-friends', label: '친구와 같이 쓰는 기능' },
      { id: OTHER, label: '직접 입력', takesWords: true },
    ],
  },
];

// Same as graffiti.feedback.other-max-length. maxLength counts UTF-16 units, never more than the server's
// character count, so a text the box takes is never refused as too long.
export const OTHER_MAX_LENGTH = 500;

export interface FeedbackAnswer {
  question: string;
  choices: string[];
  other?: string | null;
}

// One submission answers one or more questions. Anyone may send, signed in or not; nothing about the sender is
// kept but whether they were signed in.
export function sendFeedback(answers: FeedbackAnswer[]): Promise<{ id: string }> {
  return apiFetch('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });
}

// Admin view (API.md §4a): every submission, newest first, and how often each choice was ticked.
export interface FeedbackItem {
  id: string;
  signedIn: boolean;
  createdAt: string;
  answers: FeedbackAnswer[];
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
