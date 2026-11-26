import { Minus, Plus } from 'lucide-react';
import { normalizeProgress } from '../domain/library';

interface ProgressStepperProps {
  value: number;
  onChange: (value: number) => void;
  label: string;
  /** Optional known catalog total — shown as context, never silently enforced on direct input. */
  total?: number | null;
  id?: string;
}

export function ProgressStepper({ value, onChange, label, total, id }: ProgressStepperProps) {
  const inputId = id ?? `episodes-${label.replace(/\s+/g, '-').toLowerCase()}`;
  return (
    <div className="stepper">
      <label className="sr-only" htmlFor={inputId}>
        {label}
      </label>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Decrease ${label.toLowerCase()}`}
        disabled={value <= 0}
        onClick={() => onChange(normalizeProgress(value - 1))}
      >
        <Minus size={16} aria-hidden="true" />
      </button>
      <div className="stepper-input-wrap">
        <input
          id={inputId}
          className="stepper-input"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={value}
          onChange={(e) => onChange(normalizeProgress(e.target.value))}
          aria-describedby={typeof total === 'number' && total > 0 ? `${inputId}-of` : undefined}
        />
        {typeof total === 'number' && total > 0 && (
          <span className="stepper-of" id={`${inputId}-of`}>
            / {total}
          </span>
        )}
      </div>
      <button
        type="button"
        className="icon-btn"
        aria-label={`Increase ${label.toLowerCase()}`}
        onClick={() => onChange(normalizeProgress(value + 1))}
      >
        <Plus size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
