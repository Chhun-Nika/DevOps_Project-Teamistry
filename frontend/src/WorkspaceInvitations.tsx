import { useRef, useState } from 'react';
import type { FormEvent } from 'react';

import { inviteTeammate } from './user-team-api';
import { WorkspaceDialog } from './workspace-ui';

export function InviteTeammateForm({ accessToken, teamId, onClose, onSent }: {
  accessToken: string;
  teamId: string;
  onClose: () => void;
  onSent: (target: string) => void;
}) {
  const [lookup, setLookup] = useState<'username' | 'email'>('email');
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const inProgress = useRef(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = value.trim();
    if (!target || inProgress.current) return;

    inProgress.current = true;
    setSending(true);
    setError('');
    try {
      await inviteTeammate(accessToken, teamId, lookup === 'email' ? { email: target } : { username: target });
      onSent(target);
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not send the invitation.');
    } finally {
      inProgress.current = false;
      setSending(false);
    }
  }

  return (
    <WorkspaceDialog title="Invite member" onClose={() => { if (!sending) onClose(); }}>
      <form className="grid gap-3" onSubmit={submit} aria-busy={sending}>
        <label className="grid gap-2 text-sm font-semibold">
          Find by
          <select className="workspace-input font-normal" value={lookup} disabled={sending} onChange={event => {
            setLookup(event.target.value === 'email' ? 'email' : 'username');
            setValue('');
            setError('');
          }}>
            <option value="email">Email</option>
            <option value="username">Username</option>
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          {lookup === 'email' ? 'Email address' : 'Username'}
          <input
            className="workspace-input font-normal" value={value} disabled={sending} autoFocus
            type={lookup === 'email' ? 'email' : 'text'} maxLength={254} required
            placeholder={lookup === 'email' ? 'name@example.com' : 'Exact username'}
            aria-invalid={error ? true : undefined} aria-describedby={error ? 'invite-error' : undefined}
            onChange={event => { setValue(event.target.value); setError(''); }}
          />
        </label>
        {error && <p id="invite-error" role="alert" className="text-sm text-error">{error}</p>}
        <div className="mt-2 flex justify-end gap-2">
          <button type="button" className="workspace-button" disabled={sending} onClick={onClose}>Cancel</button>
          <button type="submit" className="workspace-button workspace-button-primary" disabled={sending || !value.trim()}>
            {sending ? 'Sending…' : 'Send invite'}
          </button>
        </div>
      </form>
    </WorkspaceDialog>
  );
}
