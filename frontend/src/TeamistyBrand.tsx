import logo from './assets/logo.png';

export function TeamistyMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className={`block shrink-0 overflow-hidden rounded-[10px] ${compact ? 'size-8' : 'size-9'}`} aria-hidden="true">
      <img src={logo} alt="" width="36" height="36" className="size-full scale-[2.1] object-cover" />
    </span>
  );
}

export function TeamistyBrand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`flex items-center gap-2.5 font-bold ${compact ? 'text-lg' : 'text-xl'}`}>
      <TeamistyMark compact={compact} />
      Teamisty
    </div>
  );
}
