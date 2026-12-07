export interface UserProfile {
  id: string;
  username: string;
  email: string;
  displayName: string | null;
}

interface Credentials {
  email: string;
  password: string;
}

interface SignupInput extends Credentials {
  username: string;
}

export type TeamRole = 'OWNER' | 'LEADER' | 'MEMBER';

export interface TeamMembership {
  team: { id: string; name: string; boardProvisioningStatus: 'PENDING' | 'READY' };
  role: TeamRole;
  summary?: {
    memberCount: number;
    openTaskCount?: number;
    members: Pick<UserProfile, 'id' | 'username' | 'displayName'>[];
    updatedAt: string;
  };
}

export interface TeamMember {
  userId: string;
  username: string;
  displayName: string | null;
  role: TeamRole;
}

export interface TeamPage<T> {
  items: T[];
  page: number;
  limit: number;
  hasMore: boolean;
}

export type InvitationResponse = 'ACCEPTED' | 'DECLINED';
export type InviteeLookup = { username: string } | { email: string };

interface Invitation {
  id: string;
  teamId: string;
  createdAt: string;
  respondedAt: string | null;
  status: 'PENDING' | InvitationResponse | 'CANCELLED';
}

export interface ReceivedInvitation extends Invitation {
  team: { id: string; name: string };
  inviter: { id: string; username: string; displayName: string | null };
}

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3001').replace(/\/+$/, '');

export const googleSignInUrl = `${apiBaseUrl}/auth/google`;

export class ApiError extends Error {
  constructor(readonly status: number, message: string, readonly code?: string) {
    super(message);
  }
}

async function request(path: string, options?: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}${path}`, options);
  } catch {
    throw new Error('Could not reach Teamisty. Check your connection and try again.');
  }

  if (!response.ok) {
    const body = await response.json().catch(() => undefined);
    const message = body?.error?.message;
    const code = body?.error?.code;
    throw new ApiError(
      response.status,
      typeof message === 'string' ? message : 'The request failed. Please try again.',
      typeof code === 'string' ? code : undefined,
    );
  }

  return response;
}

async function requestJson<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await request(path, options);
  return response.json();
}

function postJson<T>(path: string, body: Credentials | SignupInput): Promise<T> {
  return requestJson<T>(path, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function signUp(input: SignupInput) {
  return postJson<{ user: UserProfile }>('/auth/signup', input);
}

export function signIn(input: Credentials) {
  return postJson<{ accessToken: string }>('/auth/login', input);
}

export function getProfile(accessToken: string) {
  return requestJson<{ user: UserProfile }>('/users/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
}

const sessionRequest = { method: 'POST', credentials: 'include' } as const;

export function refreshAccessToken() {
  return requestJson<{ accessToken: string }>('/auth/refresh', sessionRequest);
}

export async function revokeSession() {
  await request('/auth/logout', sessionRequest);
}

function teamRequest(accessToken: string, method = 'GET', body?: object): RequestInit {
  const headers = new Headers({ Authorization: `Bearer ${accessToken}` });
  if (body) headers.set('Content-Type', 'application/json');
  return { method, headers, body: body ? JSON.stringify(body) : undefined };
}

function teamPath(teamId: string) {
  return `/teams/${encodeURIComponent(teamId)}`;
}

export function listTeams(accessToken: string, page: number, limit = 20, summary = false) {
  const fields = summary ? '&summary=true' : '';
  return requestJson<TeamPage<TeamMembership>>(`/users/me/teams?page=${page}&limit=${limit}${fields}`, teamRequest(accessToken));
}

export function createTeam(accessToken: string, name: string) {
  return requestJson<TeamMembership>('/teams', teamRequest(accessToken, 'POST', { name }));
}

export function getTeam(accessToken: string, teamId: string) {
  return requestJson<TeamMembership>(teamPath(teamId), teamRequest(accessToken));
}

export function listTeamMembers(accessToken: string, teamId: string, page: number, limit?: number) {
  const query = limit === undefined ? `page=${page}` : `page=${page}&limit=${limit}`;
  return requestJson<TeamPage<TeamMember>>(`${teamPath(teamId)}/members?${query}`, teamRequest(accessToken));
}

export async function changeTeamMemberRole(accessToken: string, teamId: string, userId: string, role: 'LEADER' | 'MEMBER') {
  await request(`${teamPath(teamId)}/members/${encodeURIComponent(userId)}/role`, teamRequest(accessToken, 'PATCH', { role }));
}

export async function transferTeamOwnership(accessToken: string, teamId: string, newOwnerId: string) {
  await request(`${teamPath(teamId)}/ownership`, teamRequest(accessToken, 'PATCH', { newOwnerId }));
}

export async function removeTeamMember(accessToken: string, teamId: string, userId: string) {
  await request(`${teamPath(teamId)}/members/${encodeURIComponent(userId)}`, teamRequest(accessToken, 'DELETE'));
}

export async function deleteTeam(accessToken: string, teamId: string) {
  await request(teamPath(teamId), teamRequest(accessToken, 'DELETE'));
}

export function inviteTeammate(accessToken: string, teamId: string, invitee: InviteeLookup) {
  return requestJson<{ invitation: Invitation }>(`${teamPath(teamId)}/invitations`, teamRequest(accessToken, 'POST', invitee));
}

export function listMyInvitations(accessToken: string, page: number) {
  return requestJson<TeamPage<ReceivedInvitation>>(`/invitations?page=${page}&limit=100`, teamRequest(accessToken));
}

export function respondToInvitation(accessToken: string, invitationId: string, status: InvitationResponse) {
  return requestJson<{ invitation: Invitation }>(`/invitations/${encodeURIComponent(invitationId)}`, teamRequest(accessToken, 'PATCH', { status }));
}

export async function collectTeamPages<T>(load: (page: number) => Promise<TeamPage<T>>, signal: AbortSignal) {
  const items: T[] = [];
  for (let page = 1; !signal.aborted; page += 1) {
    const result = await load(page);
    items.push(...result.items);
    if (!result.hasMore) return items;
  }
  return items;
}
