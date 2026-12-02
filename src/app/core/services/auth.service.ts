import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { DEFAULT_ADMIN } from '../constants/parcel.constants';
import { LoginResponse, Session, User } from '../models/user.model';
import { hashPassword } from '../utils/crypto.util';
import { UserService } from './user.service';

const KEY = 'cd.session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly users = inject(UserService);

  readonly session = signal<Session | null>(this.restore());
  readonly isLoggedIn = computed(() => !!this.session());
  readonly isAdmin = computed(() => this.session()?.role === 'ADMIN');
  readonly token = computed(() => this.session()?.token ?? null);

  async init(): Promise<void> {
    await this.users.load();
    if (this.users.items().length === 0) {
      const epoch = '1970-01-01T00:00:00.000Z';
      const admin: User = {
        id: DEFAULT_ADMIN.id,
        createdAt: epoch,
        updatedAt: epoch,
        deleted: false,
        name: 'Administrator',
        username: DEFAULT_ADMIN.username,
        passwordHash: hashPassword(DEFAULT_ADMIN.username, DEFAULT_ADMIN.password),
        role: 'ADMIN',
        phone: '',
        active: true,
      };
      await this.users.applyRemote([admin]); 
    }
  }

// async login(username: string, password: string): Promise<void> {
//   const name = username.trim().toLowerCase();
//   const ph = hashPassword(name, password);

//   try {
//     const res = await firstValueFrom(
//       this.http.post<LoginResponse>('/api/auth/login', { username: name, passwordHash: ph }).pipe(timeout(6000)),
//     );
//     await this.users.applyRemote([res.user]);
//     this.start(res.user, res.token, ph);
//     return;
//   } catch (e) {
//     if (e instanceof HttpErrorResponse && e.status >= 400 && e.status < 500) {
//       throw new Error(
//         e.status === 429
//           ? 'Too many attempts. Wait a minute and try again.'
//           : (e.error?.message ?? 'Wrong username or password.'),
//       );
//     }
//   }

//   const local = this.users.items().find((u) => u.username === name && u.passwordHash === ph);
//   if (!local) throw new Error('Wrong username or password.');
//   if (!local.active) throw new Error('This account is switched off. Ask the admin.');
//   this.start(local, null, ph);
//   void this.fetchToken(); 
// }
async login(username: string, password: string): Promise<void> {
  const name = username.trim().toLowerCase();
  const ph = hashPassword(name, password);

  try {
    const res = await firstValueFrom(
      this.http
        .post<LoginResponse>('/api/auth/login', { username: name, passwordHash: ph })
        .pipe(timeout(30000)), // Render free tier cold start
    );
    if (!res?.user || !res?.token) throw new Error('Invalid server response');
    await this.users.applyRemote([res.user]);
    this.start(res.user, res.token, ph);
    return;
  } catch (e) {
    console.warn('Remote login failed, trying local', e);
    if (e instanceof HttpErrorResponse && e.status >= 400 && e.status < 500) {
      throw new Error(
        e.status === 429
          ? 'Too many attempts. Wait a minute and try again.'
          : (e.error?.message ?? 'Wrong username or password.'),
      );
    }
  }

  const local = this.users.items().find((u) => u.username === name && u.passwordHash === ph);
  if (!local) throw new Error('Wrong username or password.');
  if (!local.active) throw new Error('This account is switched off. Ask the admin.');
  this.start(local, null, ph);
  void this.fetchToken();
}
  async fetchToken(): Promise<boolean> {
    const s = this.session();
    if (!s) return false;
    try {
      const res = await firstValueFrom(
        this.http.post<LoginResponse>('/api/auth/login', { username: s.username, passwordHash: s.ph }).pipe(timeout(5000)),
      );
      this.setSession({ ...s, token: res.token });
      return true;
    } catch {
      return false;
    }
  }

  clearToken(): void {
    const s = this.session();
    if (s?.token) this.setSession({ ...s, token: null });
  }

  logout(): void {
    this.session.set(null);
    localStorage.removeItem(KEY);
  }

  private start(user: User, token: string | null, ph: string): void {
    this.setSession({ userId: user.id, name: user.name, username: user.username, role: user.role, token, ph });
  }

  private setSession(s: Session): void {
    this.session.set(s);
    localStorage.setItem(KEY, JSON.stringify(s));
  }

  private restore(): Session | null {
    try {
      return JSON.parse(localStorage.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  }
}
