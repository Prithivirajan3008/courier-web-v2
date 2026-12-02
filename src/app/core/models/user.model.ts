import { BaseEntity } from './base.model';

export type Role = 'ADMIN' | 'OPERATOR' | 'DELIVERY';

export interface User extends BaseEntity {
  name: string;
  username: string;
  passwordHash: string;
  role: Role;
  phone: string;
  active: boolean;
}

export interface Session {
  userId: string;
  name: string;
  username: string;
  role: Role;
  token: string | null;
  ph: string;
}

export interface LoginResponse {
  token: string;
  user: User;
}
