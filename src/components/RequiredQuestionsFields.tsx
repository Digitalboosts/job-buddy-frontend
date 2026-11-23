'use client';

import React from 'react';
import {
  REQUIRED_APPLICATION_QUESTIONS,
  answerWithUnit,
  answerWithoutUnit,
  isAnswered,
  isPlainNumber,
  type RequiredQuestion,
} from '@/lib/applicationQuestions';
import type { ProfileAnswer } from '@/lib/api';

/** Answers as typed, by question text; yes/no answers are 'true' / 'false', unanswered ''. */
export type RequiredAnswers = Record<string, string>;

export function toRequiredAnswers(saved: Record<string, ProfileAnswer> = {}): RequiredAnswers {
  return Object.fromEntries(
    REQUIRED_APPLICATION_QUESTIONS.map(({ question, unit }) => [
      question,
      isAnswered(saved[question]) ? answerWithoutUnit(String(saved[question]), unit) : '',
    ])
  );
}

export function requiredAnswersComplete(answers: RequiredAnswers) {
  return REQUIRED_APPLICATION_QUESTIONS.every(({ question }) => answers[question]?.trim());
}

/** The answers in the shape POST /profile/details/ takes. */
export function requiredAnswersPayload(answers: RequiredAnswers) {
  return REQUIRED_APPLICATION_QUESTIONS.map(({ question, kind, unit }) => ({
    question,
    answer:
      kind === 'boolean'
        ? answers[question] === 'true'
        : answerWithUnit(answers[question] || '', unit),
  }));
}

export default function RequiredQuestionsFields({
  answers,
  onChange,
  showErrors = false,
  disabled = false,
}: {
  answers: RequiredAnswers;
  onChange: (answers: RequiredAnswers) => void;
  /** Marks empty questions, e.g. after a save was blocked. */
  showErrors?: boolean;
  disabled?: boolean;
}) {
  const set = (question: string, value: string) => onChange({ ...answers, [question]: value });
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {REQUIRED_APPLICATION_QUESTIONS.map((item, index) => (
        <QuestionField
          key={item.question}
          id={`required-question-${index}`}
          item={item}
          value={answers[item.question] || ''}
          onChange={(value) => set(item.question, value)}
          invalid={showErrors && !answers[item.question]?.trim()}
          disabled={disabled}
        />
      ))}
    </div>
  );
}

function QuestionField({
  id,
  item,
  value,
  onChange,
  invalid,
  disabled,
}: {
  id: string;
  item: RequiredQuestion;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  disabled: boolean;
}) {
  return (
    <div>
      <label
        id={`${id}-label`}
        htmlFor={item.kind === 'boolean' ? undefined : id}
        className="text-xs font-medium text-muted-foreground"
      >
        {item.question} <span className="text-danger">*</span>
      </label>
      {item.kind === 'boolean' ? (
        <div role="radiogroup" aria-labelledby={`${id}-label`} className="mt-1.5 flex gap-2">
          {[
            ['true', 'Yes'],
            ['false', 'No'],
          ].map(([optionValue, label]) => {
            const active = value === optionValue;
            return (
              <button
                key={optionValue}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange(optionValue)}
                disabled={disabled}
                className={`flex-1 rounded-md border px-3 py-2 text-xs font-medium transition-all duration-150 disabled:opacity-50
                  ${active ? 'bg-primary/10 text-primary border-primary/40' : `bg-muted text-muted-foreground hover:text-foreground ${invalid ? 'border-danger' : 'border-border'}`}`}
              >
                {label}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="relative mt-1.5">
          <input
            id={id}
            type={item.kind === 'number' ? 'number' : 'text'}
            min={item.kind === 'number' ? 0 : undefined}
            step={item.kind === 'number' ? 0.5 : undefined}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={item.placeholder}
            disabled={disabled}
            required
            aria-invalid={invalid || undefined}
            className={`input-base w-full text-xs ${item.unit ? 'pr-12' : ''} ${invalid ? 'border-danger' : ''}`}
          />
          {/* Shown while the answer is only a number, which is saved with this unit. */}
          {item.unit && (!value.trim() || isPlainNumber(value)) && (
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">
              {item.unit}
            </span>
          )}
        </div>
      )}
      {invalid && <p className="mt-1 text-2xs text-danger">This field is required</p>}
    </div>
  );
}
