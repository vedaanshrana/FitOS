interface UnitsGramsInputProps {
  unitsId: string;
  gramsId: string;
  units: string;
  grams: string;
  servingGrams: number;
  onChange: (next: { units: string; grams: string }) => void;
  className?: string;
}

/**
 * Paired segmented input allowing the user to log or edit food quantity
 * by either serving units or gram weight with live two-way conversion.
 */
export function UnitsGramsInput({
  unitsId,
  gramsId,
  units,
  grams,
  servingGrams,
  onChange,
  className = 'mt-1',
}: UnitsGramsInputProps) {
  const unitWeight = servingGrams > 0 ? servingGrams : 100;

  const handleUnitsInput = (rawValue: string) => {
    if (rawValue.trim() === '') {
      onChange({ units: '', grams: '' });
      return;
    }
    const parsed = Number(rawValue);
    if (Number.isFinite(parsed) && parsed >= 0) {
      const computedGrams = Math.round(parsed * unitWeight * 10) / 10;
      onChange({ units: rawValue, grams: String(computedGrams) });
      return;
    }
    onChange({ units: rawValue, grams });
  };

  const handleGramsInput = (rawValue: string) => {
    if (rawValue.trim() === '') {
      onChange({ units: '', grams: '' });
      return;
    }
    const parsed = Number(rawValue);
    if (Number.isFinite(parsed) && parsed >= 0) {
      const computedUnits = Math.round((parsed / unitWeight) * 100) / 100;
      onChange({ units: String(computedUnits), grams: rawValue });
      return;
    }
    onChange({ units, grams: rawValue });
  };

  const sharedInputClass =
    'min-w-0 w-full bg-transparent text-center text-base font-semibold tabular-nums text-[var(--text-primary)] [appearance:textfield] focus:outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none';

  return (
    <div className={`grid grid-cols-2 ${className}`}>
      <div className="flex min-h-[44px] items-center rounded-l-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-2 transition-colors focus-within:relative focus-within:z-10 focus-within:rounded-r-[10px] focus-within:border-[var(--accent)]">
        <input
          id={unitsId}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={units}
          onChange={(e) => handleUnitsInput(e.target.value)}
          autoComplete="off"
          aria-autocomplete="none"
          aria-label="Quantity in units"
          data-lpignore="true"
          data-form-type="other"
          className={sharedInputClass}
        />
        <span className="ml-1 shrink-0 text-xs font-medium text-[var(--text-muted)]">
          units
        </span>
      </div>
      <div className="-ml-px flex min-h-[44px] items-center rounded-r-[10px] border border-[var(--hairline-strong)] bg-[var(--bg-surface)] px-2.5 py-2 transition-colors focus-within:relative focus-within:z-10 focus-within:rounded-l-[10px] focus-within:border-[var(--accent)]">
        <input
          id={gramsId}
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={grams}
          onChange={(e) => handleGramsInput(e.target.value)}
          autoComplete="off"
          aria-autocomplete="none"
          aria-label="Quantity in grams"
          data-lpignore="true"
          data-form-type="other"
          className={sharedInputClass}
        />
        <span className="ml-1 shrink-0 text-xs font-medium text-[var(--text-muted)]">
          grams
        </span>
      </div>
    </div>
  );
}
