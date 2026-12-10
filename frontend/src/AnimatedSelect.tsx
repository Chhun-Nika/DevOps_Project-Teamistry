import { ChevronDown, Check } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { Select } from '@animate-ui/react/primitives/base-ui/select';

export type SelectOption = { value: string; label: string; disabled?: boolean };

export function AnimatedSelect({ label, value, options, onChange, disabled = false }: {
  label: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setPortalContainer(container.current?.closest('dialog') ?? null);
  }, []);

  return (
    <div ref={container} className="board-field">
      <Select.Root value={value} items={options} disabled={disabled} modal={false}
        onValueChange={next => { if (typeof next === 'string') onChange(next); }}>
        <Select.Label className="animated-select-label">{label}</Select.Label>
        <Select.Trigger id={id} type="button" className="workspace-input animated-select-trigger">
          <Select.Value className="animated-select-value">
            {selected => options.find(option => option.value === selected)?.label ?? ''}
          </Select.Value>
          <ChevronDown size={16} aria-hidden="true" />
        </Select.Trigger>
        <Select.Portal container={portalContainer}>
          <Select.Positioner side="bottom" align="start" positionMethod="fixed" alignItemWithTrigger={false}
            sideOffset={4} className="animated-select-positioner">
            <Select.Popup className="animated-select-popup">
              <Select.List className="animated-select-list">
                {options.map(option => (
                  <Select.Item key={option.value} value={option.value} disabled={option.disabled}
                    className="animated-select-option">
                    <Select.ItemText className="animated-select-option-text">{option.label}</Select.ItemText>
                    <Select.ItemIndicator className="animated-select-indicator">
                      <Check size={16} aria-hidden="true" />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
