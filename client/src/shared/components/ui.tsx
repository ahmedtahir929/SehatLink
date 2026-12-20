import React from 'react';

export interface AlertProps {
  variant: 'error' | 'warning' | 'success' | 'info';
  children: React.ReactNode;
}

export function Alert({ variant, children }: AlertProps): React.ReactElement {
  const role = variant === 'error' ? 'alert' : 'status';
  return (
    <div className={`sl-alert sl-alert-${variant}`} role={role}>
      {children}
    </div>
  );
}

export interface ProgressStepperProps {
  steps: string[];
  currentStep: number;
}

export function ProgressStepper({ steps, currentStep }: ProgressStepperProps): React.ReactElement {
  return (
    <ol className="sl-stepper" aria-label="Registration steps">
      {steps.map((label, index) => {
        const stepNumber = index + 1;
        const statusClass =
          stepNumber < currentStep
            ? 'sl-step sl-step-done'
            : stepNumber === currentStep
              ? 'sl-step sl-step-active'
              : 'sl-step';
        return (
          <li
            key={label}
            className={statusClass}
            aria-current={stepNumber === currentStep ? 'step' : undefined}
          >
            {stepNumber}. {label}
          </li>
        );
      })}
    </ol>
  );
}
