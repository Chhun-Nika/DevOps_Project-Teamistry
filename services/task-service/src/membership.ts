export type TeamRole = 'OWNER' | 'LEADER' | 'MEMBER';

export type Membership = { active: boolean; role: TeamRole };

export type BoardMember = { id: string; name: string; avatar: string };
export interface MembershipChecker {
  listBoardMembers(teamId: string): Promise<BoardMember[]>;
  getMembership(teamId: string, userId: string): Promise<Membership | null>;
}
