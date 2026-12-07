export type TeamRole = 'OWNER' | 'LEADER' | 'MEMBER';

export type Membership = { active: boolean; role: TeamRole };

export type BoardMember = { id: string; name: string; avatar: string };
export interface MembershipChecker {
  listBoardMembers(teamId: string, correlationId?: string): Promise<BoardMember[]>;
  getMembership(teamId: string, userId: string, correlationId?: string): Promise<Membership | null>;
}
