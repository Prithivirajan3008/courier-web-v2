export interface BaseEntity {
  id: string;
  createdAt: string; 
  updatedAt: string; 
  deleted: boolean;
}

export type EntityName = 'parcels' | 'users';
