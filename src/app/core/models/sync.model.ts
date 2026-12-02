import { EntityName } from './base.model';

export interface QueueItem {
  key: string;
  entity: EntityName;
  id: string;
  queuedAt: string;
}

export interface PushRequest {
  changes: { entity: EntityName; data: unknown }[];
}

export interface PushResponse {
  applied: number;
  rejected?: { entity: string; id?: string; reason: string; awb?: string; missing?: string[]; issues?: string[] }[];
  serverTime: string;
}

export interface PullResponse {
  parcels: unknown[];
  users: unknown[];
  cursor: string;
  more: boolean;
}

export type SyncState = 'idle' | 'syncing' | 'offline' | 'error' | 'unauthorized' | 'disabled';

export interface AppSettings {
  officeName: string;
  officeAddress: string;
  officeMapUrl: string;
  officePhone: string;  
  apiUrl: string;
  syncEnabled: boolean;
  theme: 'light' | 'dark' | 'system';
  historyDays: number;
}
