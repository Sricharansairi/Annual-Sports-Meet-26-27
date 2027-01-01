import { useState, useMemo, type InputHTMLAttributes } from 'react';

interface GhostInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
  className?: string;
}

/**
 * VS Code-style inline faded ghost-text autocomplete input (Admin only).
 * - Displays remaining completion in faint slate text right after cursor text.
 * - Press Tab or ArrowRight (at end) to accept.
 * - Press Escape (or keep typing) to reject.
 */
export default function GhostInput({
  value,
  onChange,
  suggestions,
  className = '',
  onKeyDown,
  ...rest
}: GhostInputProps) {
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);

  const ghostSuffix = useMemo(() => {
    if (dismissedFor === value) return '';

    // Empty input: show faint suggested default (e.g. "Player 2") if provided
    if (!value) {
      return suggestions[0] || '';
    }

    const lowerVal = value.toLowerCase();

    // 1. Direct prefix match from dictionary
    for (const candidate of suggestions) {
      if (
        candidate.length > value.length &&
        candidate.toLowerCase().startsWith(lowerVal)
      ) {
        return candidate.slice(value.length);
      }
    }

    // 2. Smart trailing-number pattern: e.g. "Player 2" -> " Name"
    if (/player\s*\d+$/i.test(value)) {
      return ' Name';
    }
    if (/team\s*$/i.test(value)) {
      return ' Name';
    }

    return '';
  }, [value, suggestions, dismissedFor]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (ghostSuffix) {
      if (e.key === 'Tab') {
        e.preventDefault();
        onChange(value + ghostSuffix);
        setDismissedFor(null);
        return;
      }
      if (
        e.key === 'ArrowRight' &&
        e.currentTarget.selectionStart === value.length &&
        e.currentTarget.selectionEnd === value.length
      ) {
        e.preventDefault();
        onChange(value + ghostSuffix);
        setDismissedFor(null);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDismissedFor(value);
        return;
      }
    }
    onKeyDown?.(e);
  };

  return (
    <div className="relative w-full">
      {/* Faded ghost overlay aligned identically with input text */}
      {ghostSuffix && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 flex items-center overflow-hidden whitespace-pre border border-transparent bg-transparent text-transparent ${className}`}
        >
          <span>{value}</span>
          <span className="text-slate-400/70">{ghostSuffix}</span>
        </div>
      )}
      <input
        {...rest}
        value={value}
        onChange={(e) => {
          setDismissedFor(null);
          onChange(e.target.value);
        }}
        onKeyDown={handleKeyDown}
        className={`relative z-10 bg-transparent ${className}`}
      />
    </div>
  );
}
