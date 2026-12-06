import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface FilterSelectOption {
  value: string;
  label: string;
  colorClass?: string;
}

interface FilterSelectProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  placeholderLabel: string;
  options: FilterSelectOption[];
}

export function FilterSelect({
  id,
  value,
  onChange,
  placeholderLabel,
  options,
}: FilterSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = options.find((opt) => opt.value === value);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="filter-select">
      <button
        id={id}
        type="button"
        className={`filter-select-trigger${open ? ' open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <span className={`filter-select-value${selectedOption?.colorClass ? ` ${selectedOption.colorClass}` : ''}`}>
          {selectedOption ? selectedOption.label : placeholderLabel}
        </span>
        <ChevronDown className="filter-select-chevron" aria-hidden="true" />
      </button>

      {open && (
        <ul className="filter-select-menu" role="listbox" aria-labelledby={id}>
          <li role="option" aria-selected={value === ''}>
            <button
              type="button"
              className={`filter-select-option${value === '' ? ' selected' : ''}`}
              onClick={() => handleSelect('')}
            >
              <span>{placeholderLabel}</span>
              {value === '' && <Check className="filter-select-check" aria-hidden="true" />}
            </button>
          </li>
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  className={`filter-select-option${isSelected ? ' selected' : ''}`}
                  onClick={() => handleSelect(opt.value)}
                >
                  <span className={opt.colorClass}>{opt.label}</span>
                  {isSelected && <Check className="filter-select-check" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
