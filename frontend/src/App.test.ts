import { afterEach, describe, expect, it, vi } from 'vitest';

import { createTeam, getProfile, inviteTeammate, listMyInvitations, listTeamMembers, removeTeamMember, respondToInvitation, signIn, signUp } from './user-team-api';

const credentials = { email: 'teammate@example.com', password: 'example-password' };
const user = { id: 'test-user', email: credentials.email, username: 'teammate', displayName: null };

afterEach(() => vi.unstubAllGlobals());

describe('User & Team account requests', () => {
  it('creates an account with the signup payload', async () => {
    const signup = { ...credentials, username: user.username };
    const createdUser = { ...user, displayName: user.username };
    const fetch = vi.fn().mockResolvedValue(Response.json({ user: createdUser }, { status: 201 }));
    vi.stubGlobal('fetch', fetch);

    await expect(signUp(signup)).resolves.toEqual({ user: createdUser });
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/\/auth\/signup$/), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(signup),
    });
  });

  it('accepts the login cookie and authorizes profile lookup with the access token', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ accessToken: 'example-token' }))
      .mockResolvedValueOnce(Response.json({ user }));
    vi.stubGlobal('fetch', fetch);

    const { accessToken } = await signIn(credentials);
    await expect(getProfile(accessToken)).resolves.toEqual({ user });
    expect(fetch).toHaveBeenNthCalledWith(1, expect.stringMatching(/\/auth\/login$/), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
    });
    expect(fetch).toHaveBeenNthCalledWith(2, expect.stringMatching(/\/users\/me$/), {
      headers: { Authorization: 'Bearer example-token' },
    });
  });

  it('surfaces duplicate-account and invalid-credentials errors', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({
        error: { code: 'ACCOUNT_CONFLICT', message: 'Username or email is already registered.' },
      }, { status: 409 }))
      .mockResolvedValueOnce(Response.json({
        error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' },
      }, { status: 401 }));
    vi.stubGlobal('fetch', fetch);

    await expect(signUp({ ...credentials, username: user.username })).rejects.toThrow('Username or email is already registered.');
    await expect(signIn(credentials)).rejects.toThrow('Email or password is incorrect.');
  });
});

describe('User & Team workspace requests', () => {
  it('authenticates team creation and requests the selected member page', async () => {
    const membership = {
      team: { id: 'team-id', name: 'Workbench', boardProvisioningStatus: 'PENDING' },
      role: 'OWNER',
    };
    const page = { page: 2, limit: 20, hasMore: false, items: [] };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(membership, { status: 201 }))
      .mockResolvedValueOnce(Response.json(page));
    vi.stubGlobal('fetch', fetch);

    await expect(createTeam('example-token', 'Workbench')).resolves.toEqual(membership);
    const [path, options] = fetch.mock.calls[0];
    expect(path).toMatch(/\/teams$/);
    expect(options.method).toBe('POST');
    expect(options.headers.get('Authorization')).toBe('Bearer example-token');
    expect(options.body).toBe(JSON.stringify({ name: 'Workbench' }));
    await expect(listTeamMembers('example-token', 'team-id', 2)).resolves.toEqual(page);
    expect(fetch.mock.calls[1][0]).toMatch(/\/teams\/team-id\/members\?page=2$/);
  });

  it('preserves the task-check error code so the UI can explain blocked removal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
      error: { code: 'TASK_CHECK_UNAVAILABLE', message: 'The member’s active tasks could not be checked.' },
    }, { status: 503 })));

    await expect(removeTeamMember('example-token', 'team-id', 'user-id')).rejects.toMatchObject({
      status: 503,
      code: 'TASK_CHECK_UNAVAILABLE',
    });
  });
});

it('sends an exact invitee lookup and uses the invitation response contract', async () => {
  const invitation = { id: 'invitation-id', teamId: 'team-id', status: 'PENDING' };
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({ invitation }, { status: 201 }))
    .mockResolvedValueOnce(Response.json({ items: [], page: 2, limit: 100, hasMore: false }))
    .mockResolvedValueOnce(Response.json({ invitation: { ...invitation, status: 'ACCEPTED' } }));
  vi.stubGlobal('fetch', fetch);

  await inviteTeammate('example-token', 'team-id', { email: 'teammate@example.com' });
  await listMyInvitations('example-token', 2);
  await respondToInvitation('example-token', invitation.id, 'ACCEPTED');

  const [[invitePath, inviteOptions], [listPath], [respondPath, respondOptions]] = fetch.mock.calls;
  expect(invitePath).toMatch(/\/teams\/team-id\/invitations$/);
  expect(inviteOptions.method).toBe('POST');
  expect(inviteOptions.body).toBe(JSON.stringify({ email: 'teammate@example.com' }));
  expect(listPath).toMatch(/\/invitations\?page=2&limit=100$/);
  expect(respondPath).toMatch(/\/invitations\/invitation-id$/);
  expect(respondOptions.method).toBe('PATCH');
  expect(respondOptions.body).toBe(JSON.stringify({ status: 'ACCEPTED' }));
});
