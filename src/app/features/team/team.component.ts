import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ROLES } from '../../core/constants/parcel.constants';
import { RoleLabelPipe } from '../../core/pipes/labels.pipe';
import { Role, User } from '../../core/models/user.model';
import { AuthService } from '../../core/services/auth.service';
import { ConfirmService } from '../../core/services/confirm.service';
import { ToastService } from '../../core/services/toast.service';
import { UserService } from '../../core/services/user.service';
import { IconComponent } from '../../shared/icon.component';
import { SelectComponent } from '../../shared/select.component';
import { DigitsDirective, TitleCaseDirective } from '../../shared/input-format.directives';
import { PHONE_PATTERN } from '../../core/utils/format.util';

@Component({
  selector: 'app-team',
  imports: [TitleCaseDirective, DigitsDirective, SelectComponent, ReactiveFormsModule, RoleLabelPipe, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h1 class="page-title">Team</h1>
        <p class="mt-1 max-w-prose text-sm text-muted">People who can sign in. Delivery staff and admins can be given parcels to deliver.</p>
      </div>
      <button class="btn btn-primary hidden shrink-0 sm:inline-flex" (click)="startNew()">
        <app-icon name="plus" [size]="18" />Add person
      </button>
    </div>

    <div class="mt-4 grid grid-cols-3 gap-2 sm:gap-3">
      <div class="card flex items-center gap-2.5 p-3 sm:p-4">
        <span class="hidden size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand sm:grid"><app-icon name="users" [size]="18" /></span>
        <div class="min-w-0">
          <p class="text-xl font-extrabold leading-none sm:text-2xl">{{ users.items().length }}</p>
          <p class="mt-1 truncate text-xs text-muted">People</p>
        </div>
      </div>
      <div class="card flex items-center gap-2.5 p-3 sm:p-4">
        <span class="hidden size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand sm:grid"><app-icon name="shield" [size]="18" /></span>
        <div class="min-w-0">
          <p class="text-xl font-extrabold leading-none sm:text-2xl">{{ admins() }}</p>
          <p class="mt-1 truncate text-xs text-muted">Active admins</p>
        </div>
      </div>
      <div class="card flex items-center gap-2.5 p-3 sm:p-4">
        <span class="hidden size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand sm:grid"><app-icon name="truck" [size]="18" /></span>
        <div class="min-w-0">
          <p class="text-xl font-extrabold leading-none sm:text-2xl">{{ delivery() }}</p>
          <p class="mt-1 truncate text-xs text-muted">Delivery</p>
        </div>
      </div>
    </div>

    <div class="mt-4 grid items-start gap-4 pb-24 sm:pb-6 lg:grid-cols-[1.3fr_1fr]">
      <section class="card divide-y divide-line overflow-hidden">
        @for (u of users.sorted(); track u.id) {
          <div class="row-in flex items-center gap-3 p-3 transition-colors hover:bg-surface-2 sm:p-4" [class.opacity-60]="!u.active">
            <span class="grid size-11 shrink-0 place-items-center rounded-full bg-brand-soft text-base font-extrabold text-brand ring-2 ring-surface">
              {{ u.name.charAt(0).toUpperCase() }}
            </span>

            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <p class="max-w-full truncate font-semibold">{{ u.name }}</p>
                @if (u.id === auth.session()?.userId) { <span class="badge badge-neutral">You</span> }
                @if (!u.active) { <span class="badge badge-neutral">Switched off</span> }
              </div>
              <div class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                <span class="inline-flex min-w-0 items-center gap-1"><app-icon name="user" [size]="14" /><span class="truncate">{{ u.username }}</span></span>
                <span class="inline-flex items-center gap-1 font-semibold text-brand"><app-icon name="shield" [size]="14" />{{ u.role | roleLabel }}</span>
                @if (u.phone) {
                  <a class="inline-flex items-center gap-1 hover:text-brand" [href]="'tel:' + u.phone"><app-icon name="phone" [size]="14" />{{ u.phone }}</a>
                }
              </div>
            </div>

            <div class="flex shrink-0 items-center gap-1.5">
              <button class="btn btn-outline btn-sm" aria-label="Edit" (click)="edit(u)">
                <app-icon name="edit" [size]="16" /><span class="hidden sm:inline">Edit</span>
              </button>
              @if (u.id !== auth.session()?.userId) {
                <button class="btn btn-danger btn-sm" aria-label="Delete" (click)="remove(u)"><app-icon name="trash" [size]="16" /></button>
              }
            </div>
          </div>
        } @empty {
          <div class="grid place-items-center gap-2 p-10 text-center text-muted">
            <app-icon name="users" [size]="32" />
            <p class="text-sm">No people yet. Add the first person to get started.</p>
          </div>
        }
      </section>

      @if (open()) {
        <div class="fixed inset-0 z-30 bg-black/50 lg:hidden" (click)="open.set(false)" aria-hidden="true"></div>

        <form
          [formGroup]="form"
          (ngSubmit)="save()"
          class="pop card fixed bottom-[var(--safe-bottom)] left-[var(--safe-left)] right-[var(--safe-right)] z-40 flex max-h-[calc(92dvh-var(--safe-top)-var(--safe-bottom))] flex-col overflow-hidden rounded-b-none rounded-t-3xl lg:sticky lg:inset-auto lg:top-4 lg:z-auto lg:max-h-none lg:rounded-2xl"
        >
          <div class="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-line lg:hidden"></div>

          <div class="flex items-center justify-between gap-3 px-4 pb-2 pt-3 sm:px-5 lg:pt-5">
            <h2 class="flex items-center gap-2 font-bold">
              <span class="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand"><app-icon [name]="editing() ? 'edit' : 'plus'" [size]="16" /></span>
              {{ editing() ? 'Edit person' : 'Add person' }}
            </h2>
            <button type="button" class="btn btn-ghost btn-sm" aria-label="Close" (click)="open.set(false)"><app-icon name="close" [size]="18" /></button>
          </div>

          <div class="flex-1 space-y-4 overflow-y-auto px-4 pb-4 pt-2 sm:px-5">
            <div>
              <label class="label" for="n">Full name</label>
              <div class="relative">
                <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><app-icon name="user" [size]="18" /></span>
                <input id="n" class="input !pl-10" appTitle formControlName="name" autocomplete="name" />
              </div>
              @if (invalid('name')) { <p class="field-error">Enter the full name.</p> }
            </div>

            <div>
              <label class="label" for="un">Username</label>
              <div class="relative">
                <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><app-icon name="at" [size]="18" /></span>
                <input id="un" class="input !pl-10" formControlName="username" autocapitalize="none" autocomplete="off" />
              </div>
              @if (form.controls.username.errors?.['taken']) {
                <p class="field-error">That username is taken.</p>
              } @else if (invalid('username')) {
                <p class="field-error">Use at least 3 characters: letters, digits, dot, dash or underscore.</p>
              }
            </div>

            <div>
              <label class="label" for="pw">{{ editing() ? 'New password (leave empty to keep)' : 'Password' }}</label>
              <div class="relative">
                <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><app-icon name="lock" [size]="18" /></span>
                <input id="pw" class="input !pl-10" type="password" formControlName="password" autocomplete="new-password" />
              </div>
              @if (invalid('password')) {
                <p class="field-error">{{ form.controls.password.errors?.['required'] ? 'Enter a password.' : 'Use at least 6 characters.' }}</p>
              }
            </div>

            <div class="grid gap-4 sm:grid-cols-2">
              <div>
                <label class="label" for="r">Role</label>
                <app-select inputId="r" formControlName="role" [options]="roles" />
              </div>
              <div>
                <label class="label" for="ph">Phone</label>
                <div class="relative">
                  <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"><app-icon name="phone" [size]="18" /></span>
                  <input id="ph" class="input num !pl-10" [appDigits]="10" inputmode="numeric" placeholder="10 digit mobile" formControlName="phone" />
                </div>
                @if (invalid('phone')) { <p class="field-error">Enter exactly 10 digits.</p> }
              </div>
            </div>

            <label class="flex cursor-pointer items-center gap-3 rounded-xl border border-line bg-surface-2 p-3 text-sm font-semibold">
              <input type="checkbox" class="size-5 accent-[var(--brand)]" formControlName="active" />
              <span>Can sign in and receive parcels</span>
            </label>
          </div>

          <div class="flex gap-2 border-t border-line bg-surface px-4 py-3 sm:px-5">
            <button class="btn btn-primary flex-1 justify-center" type="submit"><app-icon name="check" [size]="18" />Save</button>
            <button class="btn btn-ghost flex-1 justify-center sm:flex-none" type="button" (click)="open.set(false)">Cancel</button>
          </div>
        </form>
      }
    </div>

    @if (!open()) {
      <button
        class="btn btn-primary fixed bottom-[calc(1.25rem+var(--safe-bottom))] right-[calc(1rem+var(--safe-right))] z-20 size-14 justify-center !rounded-full p-0 shadow-lg sm:hidden"
        aria-label="Add person"
        (click)="startNew()"
      >
        <app-icon name="plus" [size]="24" />
      </button>
    }
  `,
})
export class TeamComponent {
  protected readonly users = inject(UserService);
  protected readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirmer = inject(ConfirmService);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly roles = ROLES;
  protected readonly open = signal(false);
  protected readonly editing = signal<User | null>(null);
  protected readonly admins = computed(() => this.users.items().filter((u) => u.role === 'ADMIN' && u.active).length);
  protected readonly delivery = computed(() => this.users.items().filter((u) => u.role === 'DELIVERY').length);
  protected readonly submitted = signal(false);

  protected readonly form = this.fb.group({
    name: ['', Validators.required],
    username: ['', [Validators.required, Validators.pattern(/^[a-zA-Z0-9._-]{3,}$/)]],
    password: ['', Validators.minLength(6)],
    role: ['DELIVERY' as Role],
    phone: ['', Validators.pattern(PHONE_PATTERN)],
    active: [true],
  });

  protected invalid(name: string): boolean {
    const c = this.form.get(name);
    return !!c && c.invalid && (c.dirty || this.submitted());
  }

  protected startNew(): void {
    this.submitted.set(false);
    this.editing.set(null);
    this.form.reset({ name: '', username: '', password: '', role: 'DELIVERY', phone: '', active: true });
    this.form.controls.password.addValidators(Validators.required);
    this.form.controls.password.updateValueAndValidity();
    this.open.set(true);
  }

  protected edit(u: User): void {
    this.submitted.set(false);
    this.editing.set(u);
    this.form.reset({ name: u.name, username: u.username, password: '', role: u.role, phone: u.phone, active: u.active });
    this.form.controls.password.removeValidators(Validators.required);
    this.form.controls.password.updateValueAndValidity();
    this.open.set(true);
  }

  protected async save(): Promise<void> {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const v = this.form.getRawValue();
    const current = this.editing();
    if (this.users.usernameTaken(v.username, current?.id)) return void this.form.controls.username.setErrors({ taken: true });
    if (current && v.username.toLowerCase() !== current.username && !v.password) {
      this.toast.error('Enter a new password when you change the username.');
      return;
    }
    if (current?.role === 'ADMIN' && (v.role !== 'ADMIN' || !v.active) && this.admins() <= 1) {
      this.toast.error('Keep at least one active admin.');
      return;
    }
    if (current) await this.users.update(current, v);
    else await this.users.create(v);
    this.toast.ok('Saved');
    this.open.set(false);
  }

  protected async remove(u: User): Promise<void> {
    if (u.role === 'ADMIN' && this.admins() <= 1) return void this.toast.error('Keep at least one active admin.');
    const ok = await this.confirmer.ask({
      title: `Delete ${u.name}?`,
      message: 'Parcels already given to this person keep their name.',
      confirmText: 'Delete person',
    });
    if (!ok) return;
    await this.users.remove(u);
    this.toast.ok('Deleted');
  }
}