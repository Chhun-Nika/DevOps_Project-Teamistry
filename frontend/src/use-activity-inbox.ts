import { useCallback, useEffect, useRef, useState } from 'react';

export interface ActivityNotification {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  readAt: string | null;
  linkedTeamId: string | null;
  linkedTaskId: string | null;
}

const baseUrl = (import.meta.env.VITE_NOTIFICATION_API_BASE_URL || 'http://localhost:3003').replace(/\/+$/, '');

async function notificationRequest(path: string, accessToken: string, method: 'GET' | 'PATCH' = 'GET', signal?: AbortSignal) {
  const response = await fetch(`${baseUrl}/notifications${path}`, {
    method, signal, headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) throw new Error('Could not reach activity notifications.');
  return response;
}

export function useActivityInbox(accessToken: string, expanded: boolean) {
  const [items, setItems] = useState<ActivityNotification[]>();
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const mutation = useRef(false);
  const request = useRef<AbortController>(undefined);

  const refresh = useCallback(async () => {
    if (mutation.current) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const [count, notifications] = await Promise.all([
        notificationRequest('/unread-count?kind=task', accessToken, 'GET', controller.signal).then(response => response.json()),
        expanded
          ? notificationRequest('?kind=task', accessToken, 'GET', controller.signal).then(response => response.json())
          : undefined,
      ]);
      if (controller.signal.aborted) return;
      setUnreadCount(count.unreadCount);
      if (notifications) setItems(notifications);
      setError('');
    } catch {
      if (!controller.signal.aborted) setError('Activity notifications are unavailable.');
    }
  }, [accessToken, expanded]);

  useEffect(() => {
    let active = true;
    let timer: number;
    async function poll() {
      if (!document.hidden) await refresh();
      if (active) timer = window.setTimeout(() => void poll(), 60_000);
    }
    function onVisible() {
      if (!document.hidden) void refresh();
    }
    void poll();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearTimeout(timer);
      request.current?.abort();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh]);

  async function markRead(id?: string) {
    if (mutation.current) return;
    mutation.current = true;
    request.current?.abort();
    setSaving(true);
    try {
      const path = id ? `/${encodeURIComponent(id)}/read` : '/read-all?kind=task';
      await notificationRequest(path, accessToken, 'PATCH');
      const readAt = new Date().toISOString();
      setItems(current => current?.map(item => !item.readAt && (!id || id === item.id) ? { ...item, readAt } : item));
    } catch {
      setError('Could not mark activity notifications as read.');
      return;
    } finally {
      mutation.current = false;
      setSaving(false);
    }
    await refresh();
  }

  return { items, unreadCount, error, saving, refresh, markRead };
}
