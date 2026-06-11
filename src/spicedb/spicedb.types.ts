export type SpiceDbNodeRelation = 'owner' | 'viewer' | 'editor' | 'parent';

export type SpiceDbNodePermission = 'view' | 'edit' | 'delete' | 'share';

export interface SpiceDbRelationshipInput {
  resourceType: string;
  resourceId: string;
  relation: string;
  subjectType: string;
  subjectId: string;
}
