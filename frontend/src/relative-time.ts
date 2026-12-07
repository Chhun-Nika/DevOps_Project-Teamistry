const shortTime = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'narrow' });

export function relativeTime(value: string) {
  const timestamp = new Date(value);
  const elapsed = Math.max(0, Date.now() - timestamp.getTime());
  if (elapsed < 60_000) return 'Just now';
  if (elapsed < 3_600_000) return `${Math.floor(elapsed / 60_000)}m ago`;
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (timestamp.toDateString() === yesterday.toDateString()) return 'Yesterday';
  if (elapsed < 86_400_000) return `${Math.floor(elapsed / 3_600_000)}h ago`;
  const days = Math.floor(elapsed / 86_400_000);
  if (days < 30) return shortTime.format(-days, 'day');
  if (days < 365) return shortTime.format(-Math.floor(days / 30), 'month');
  return shortTime.format(-Math.floor(days / 365), 'year');
}
