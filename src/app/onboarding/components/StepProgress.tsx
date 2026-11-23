'use client';

import React from 'react';
import { Check } from 'lucide-react';

export interface StepMeta {
  key: string;
  label: string;
}

interface StepProgressProps {
  steps: StepMeta[];
  currentStep: number;
  maxStepReached: number;
  onStepClick: (index: number) => void;
}

export default function StepProgress({
  steps,
  currentStep,
  maxStepReached,
  onStepClick,
}: StepProgressProps) {
  return (
    <div className="flex items-center">
      {steps.map((step, index) => {
        const isComplete = index < currentStep;
        const isActive = index === currentStep;
        const isClickable = index <= maxStepReached;

        return (
          <React.Fragment key={step.key}>
            <button
              type="button"
              onClick={() => isClickable && onStepClick(index)}
              disabled={!isClickable}
              className={`flex items-center gap-2 group ${isClickable ? 'cursor-pointer' : 'cursor-not-allowed'}`}
            >
              <span
                className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-semibold border transition-all duration-150 flex-shrink-0
                  ${isComplete ? 'bg-primary text-primary-foreground border-primary' : ''}
                  ${isActive ? 'bg-primary/10 text-primary border-primary' : ''}
                  ${!isComplete && !isActive ? 'bg-muted text-muted-foreground border-border' : ''}
                `}
              >
                {isComplete ? <Check size={13} /> : index + 1}
              </span>
              <span
                className={`text-xs font-medium hidden sm:inline whitespace-nowrap
                  ${isActive ? 'text-foreground' : isComplete ? 'text-muted-foreground' : 'text-muted-foreground/60'}
                `}
              >
                {step.label}
              </span>
            </button>
            {index < steps.length - 1 && (
              <div
                className={`h-px flex-1 mx-2 sm:mx-3 min-w-[12px] ${index < currentStep ? 'bg-primary' : 'bg-border'}`}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}
