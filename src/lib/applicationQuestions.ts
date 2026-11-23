// Easy Apply questions every user must answer before applying. Answers are saved on the backend
// under the exact question text (POST /profile/details/), so the text must not change.

import type { ProfileAnswer, ProfileDetails } from './api';

export type RequiredQuestionKind = 'text' | 'number' | 'boolean';

export interface RequiredQuestion {
  question: string;
  kind: RequiredQuestionKind;
  placeholder?: string;
  /** Added to an answer that is only a number: 5 is saved as "5 LPA". */
  unit?: string;
}

export const REQUIRED_APPLICATION_QUESTIONS: RequiredQuestion[] = [
  { question: 'Notice period?', kind: 'text', placeholder: 'e.g. 30', unit: 'days' },
  { question: 'Willing to relocate?', kind: 'boolean' },
  { question: 'Expected salary?', kind: 'text', placeholder: 'e.g. 12', unit: 'LPA' },
  { question: 'Current salary?', kind: 'text', placeholder: 'e.g. 8', unit: 'LPA' },
  { question: 'Total work experience?', kind: 'number', placeholder: 'Years, e.g. 3' },
  { question: 'Available for immediate joining?', kind: 'boolean' },
];

const REQUIRED_TEXTS = new Set(REQUIRED_APPLICATION_QUESTIONS.map((item) => item.question));

export function isRequiredQuestion(question: string) {
  return REQUIRED_TEXTS.has(question);
}

export function isAnswered(answer: ProfileAnswer | null | undefined) {
  return typeof answer === 'boolean' || (answer != null && String(answer).trim() !== '');
}

/** Required questions without a saved answer. */
export function missingRequiredQuestions(answers: ProfileDetails['application_answers'] = {}) {
  return REQUIRED_APPLICATION_QUESTIONS.filter((item) => !isAnswered(answers[item.question]));
}

// The backend accepts string | number | boolean; keep typed values typed.
export function parseAnswer(value: string): ProfileAnswer {
  const trimmed = value.trim();
  if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === 'true';
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

const PLAIN_NUMBER = /^\d+(\.\d+)?$/;

export function isPlainNumber(value: string) {
  return PLAIN_NUMBER.test(value.trim());
}

/** The answer to save: a plain number gets the question's unit ("5" -> "5 LPA"). */
export function answerWithUnit(value: string, unit?: string): ProfileAnswer {
  if (unit && isPlainNumber(value)) return `${value.trim()} ${unit}`;
  return parseAnswer(value);
}

/** A saved answer for editing: "5 LPA" shows as "5", the unit being shown beside the box. */
export function answerWithoutUnit(saved: string, unit?: string) {
  if (!unit) return saved;
  const number = saved.trim().match(new RegExp(`^(\\d+(?:\\.\\d+)?)\\s*${unit}$`, 'i'))?.[1];
  return number ?? saved;
}
