import { useEffect, useId, useRef } from 'react';
import type { ReactNode } from 'react';

export type MenuName = 'teams' | 'notifications' | 'account';
export type PopoverPlacement = 'header' | 'rail-up' | 'rail-start';
export interface WorkspaceMenus {
  active?: MenuName;
  setActive: (menu?: MenuName) => void;
}

export function WorkspacePopover({ name, menus, placement, label, title, className = '', trigger, onOpen, children }: {
  name: MenuName;
  menus: WorkspaceMenus;
  placement: PopoverPlacement;
  label: string;
  title?: string;
  className?: string;
  trigger: ReactNode;
  onOpen?: () => void;
  children: (close: (restoreFocus?: boolean) => void) => ReactNode;
}) {
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const { active, setActive } = menus;
  const open = active === name;

  useEffect(() => {
    if (!open) return;
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setActive(undefined);
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      setActive(undefined);
      button.current?.focus();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, setActive]);

  function close(restoreFocus = false) {
    if (restoreFocus) button.current?.focus();
    setActive(undefined);
  }

  return (
    <div ref={container} className="relative">
      <button type="button" ref={button} className={`team-rail-trigger ${className}`} title={title}
        aria-label={label} aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => {
          if (open) close();
          else { setActive(name); onOpen?.(); }
        }}>
        {trigger}
      </button>
      {open && (
        <div id={panelId} className={`team-popover team-popover-${placement}${name === 'notifications' ? ' notification-popover' : ''}`}>
          {children(close)}
        </div>
      )}
    </div>
  );
}
