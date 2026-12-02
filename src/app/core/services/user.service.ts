import { computed, Injectable } from '@angular/core';
import { SyncedRepository } from '../data/synced-repository';
import { Role, User } from '../models/user.model';
import { hashPassword } from '../utils/crypto.util';
import { cleanPhone, titleCase } from '../utils/format.util';
import { nowIso } from '../utils/date.util';
import { newId } from '../utils/id.util';

export interface UserInput {
  name: string;
  username: string;
  password?: string;
  role: Role;
  phone: string;
  active: boolean;
}

@Injectable({ providedIn: 'root' })
export class UserService extends SyncedRepository<User> {
  protected readonly entity = 'users' as const;

  readonly sorted = computed(() => [...this.items()].sort((a, b) => a.name.localeCompare(b.name)));
readonly deliveryStaff = computed(() => this.sorted().filter((u) => u.active));

  byId(id: string | null | undefined): User | undefined {
    return id ? this.items().find((u) => u.id === id) : undefined;
  }

  usernameTaken(username: string, exceptId?: string): boolean {
    const u = username.trim().toLowerCase();
    return this.items().some((x) => x.username === u && x.id !== exceptId);
  }

  create(input: UserInput): Promise<User> {
    const username = input.username.trim().toLowerCase();
    const ts = nowIso();
    return this.save({
      id: newId(),
      createdAt: ts,
      updatedAt: ts,
      deleted: false,
      name: titleCase(input.name.trim()),
      username,
      passwordHash: hashPassword(username, input.password ?? ''),
      role: input.role,
      phone: cleanPhone(input.phone),
      active: input.active,
    });
  }

  update(user: User, input: UserInput): Promise<User> {
    const username = input.username.trim().toLowerCase();
    return this.save({
      ...user,
      name: titleCase(input.name.trim()),
      username,
      role: input.role,
      phone: cleanPhone(input.phone),
      active: input.active,
      passwordHash: input.password ? hashPassword(username, input.password) : user.passwordHash,
    });
  }
}
