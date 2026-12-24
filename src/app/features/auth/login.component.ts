import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/icon.component';

import { SettingsService } from '../../core/services/settings.service';
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="grid h-full overflow-y-auto lg:grid-cols-[1.1fr_1fr]">
      <section class="relative hidden flex-col justify-between overflow-hidden bg-nav p-12 text-nav-ink lg:flex">
<!-- Left panel -->
<!-- Left panel -->
<div class="flex items-center gap-4">
  <img
    src="images/Priya-agency-logo.png"
    alt="Priya Agency"
    class="h-24 w-auto object-contain"
  />
  <span class="text-4xl">
    <span class="font-black text-[#FF6B6B]">Priya</span>
    <span class="font-semibold text-[#2ED8A3]"> Agency</span>
  </span>
</div>
        <div class="max-w-md">
          <h1 class="pop text-4xl leading-tight font-extrabold text-white">Every parcel on your counter, accounted for.</h1>
          <p class="mt-4 text-base leading-relaxed">Log what arrives from the main branch, hand it to your delivery staff, book your area's outgoing parcels, and close the day with the cash matching the register.</p>
          <ul class="mt-8 space-y-3 text-sm">
            <li class="flex items-center gap-3"><app-icon name="inbound" />Works with no internet. Syncs when the server is on.</li>
            <li class="flex items-center gap-3"><app-icon name="scan" />Scan the AWB barcode to load a parcel.</li>
            <li class="flex items-center gap-3"><app-icon name="upload" />Upload Excel sheets instead of retyping paper lists.</li>
          </ul>
        </div>
        <div class="h-1.5 w-32 rounded-full bg-tape transition-all duration-500 hover:w-48"></div>
      </section>

      <section class="grid place-items-center p-6">
        <form [formGroup]="form" (ngSubmit)="submit()" class="pop w-full max-w-sm space-y-5">
<!-- Mobile header (lg:hidden) -->
<!-- Mobile header (lg:hidden) -->
<div class="lg:hidden flex items-center gap-3">
  <img
    src="images/Priya-agency-logo.png"
    alt="Priya Agency"
    class="h-16 w-auto object-contain"
  />
  <span class="text-2xl">
    <span class="font-black text-[#FF6B6B]">Priya</span>
    <span class="font-semibold text-[#2ED8A3]"> Agency</span>
  </span>
</div>
          <div>
            <h2 class="page-title">Sign in</h2>
            <p class="mt-1 text-sm text-muted">Use the account your admin created for you.</p>
          </div>

          <div>
            <label class="label" for="u">Username</label>
            <input id="u" class="input" formControlName="username" autocomplete="username" autocapitalize="none" />
          </div>
          <div>
            <label class="label" for="p">Password</label>
            <div class="relative">
              <input
                id="p"
                class="input pr-11"
                [type]="showPassword() ? 'text' : 'password'"
                formControlName="password"
                autocomplete="current-password"
              />
              <button
                type="button"
                class="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted transition-colors hover:text-ink focus-visible:text-brand focus-visible:outline-none"
                [attr.aria-label]="showPassword() ? 'Hide password' : 'Show password'"
                [attr.aria-pressed]="showPassword()"
                [title]="showPassword() ? 'Hide password' : 'Show password'"
                (click)="showPassword.set(!showPassword())"
              >
                @if (showPassword()) {
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                } @else {
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                }
              </button>
            </div>
          </div>

          @if (error()) {
            <p class="rounded-lg bg-bad-soft px-3 py-2 text-sm font-medium text-bad" role="alert">{{ error() }}</p>
          }

          <button class="btn btn-primary w-full" type="submit" [disabled]="form.invalid || busy()">@if (busy()) { <span class="spin"></span> }{{ busy() ? 'Signing in' : 'Sign in' }}</button>
        </form>
      </section>
    </div>
  `,
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly showPassword = signal(false);
  protected readonly form = this.fb.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  protected async submit(): Promise<void> {
    if (this.form.invalid) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const { username, password } = this.form.getRawValue();
      await this.auth.login(username, password);
      await this.router.navigate(['/home']);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'Could not sign in.');
    } finally {
      this.busy.set(false);
    }
  }
  constructor() {
  fetch(`${inject(SettingsService).settings().apiUrl}/api/health`).catch(() => undefined);
}
}