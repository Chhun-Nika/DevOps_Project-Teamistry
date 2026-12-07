import type { BoardMember, Membership, MembershipChecker } from './membership';

export class MembershipDependencyError extends Error {}

export class MembershipHttpClient implements MembershipChecker {
  constructor(private readonly baseUrl: string, private readonly token: string) {}

  private async request(path: string, correlationId?: string) {
    try {
      const response = await fetch(`${this.baseUrl.replace(/\/+$/, '')}${path}`, {
        headers: {
          'X-Service-Token': this.token,
          ...(correlationId ? { 'X-Correlation-ID': correlationId } : {}),
        },
        signal: AbortSignal.timeout(5000)
      });
      if (!response.ok && response.status !== 404) {
        throw new MembershipDependencyError(`Membership service returned ${response.status}.`);
      }
      return response;
    } catch (error) {
      if (error instanceof MembershipDependencyError) throw error;
      throw new MembershipDependencyError('Membership service is unavailable.');
    }
  }

  async getMembership(teamId: string, userId: string, correlationId?: string): Promise<Membership | null> {
    const response = await this.request(`/internal/teams/${encodeURIComponent(teamId)}/members/${encodeURIComponent(userId)}`, correlationId);
    if (response.status === 404) return null;
    const body = await response.json() as { isActiveMember?: boolean; role?: Membership['role'] };
    return body.isActiveMember && body.role ? { active: true, role: body.role } : { active: false, role: 'MEMBER' };
  }

  async listBoardMembers(teamId: string, correlationId?: string): Promise<BoardMember[]> {
    const response = await this.request(`/internal/teams/${encodeURIComponent(teamId)}/board-members`, correlationId);
    return response.status === 404 ? [] : response.json() as Promise<BoardMember[]>;
  }
}
