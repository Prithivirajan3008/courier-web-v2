import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TimeAgoPipe } from '../core/pipes/time-ago.pipe';
import { RoleLabelPipe } from '../core/pipes/labels.pipe';
import { AuthService } from '../core/services/auth.service';
import { ParcelService } from '../core/services/parcel.service';
import { ScannerService } from '../core/services/scanner.service';
import { SettingsService } from '../core/services/settings.service';
import { SyncService } from '../core/services/sync.service';
import { ThemeService } from '../core/services/theme.service';
import { IconComponent } from '../shared/icon.component';

interface NavItem {
  path: string;
  label: string;
  icon: string;
  admin?: boolean;
  emoji?: string;
}

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgTemplateOutlet, IconComponent, TimeAgoPipe, RoleLabelPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ng-template #nav>
      <div class="flex items-center gap-3 px-5 py-5">
        <img src="images/Priya-agency-logo.png" alt="Priya Agency" class="size-9 shrink-0 rounded-lg object-contain" />
        <div class="min-w-0">
          <p class="truncate text-lg leading-tight tracking-wide">
  <span class="font-black text-[#E5484D]">Priya</span> <span class="font-semibold text-[#1FA87F]"> Agency</span>
</p>
          <!-- <p class="truncate text-xs text-nav-ink/80">{{ settings.settings().officeName }}</p> -->
        </div>
      </div>
      <nav class="nav-scroll flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Main">
        @for (item of items; track item.path) {
          @if (!item.admin || auth.isAdmin()) {
            <a [routerLink]="item.path" routerLinkActive="nav-active bg-white/10 text-white" (click)="drawer.set(false)"
              class="nav-link flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold text-nav-ink transition-colors hover:bg-white/5 hover:text-white">
              <app-icon [name]="item.icon" />{{ item.label }}
            </a>
          }
        }
      </nav>
      <div class="border-t border-white/10 p-4 text-xs text-nav-ink/80">
        <p class="font-semibold text-white">{{ auth.session()?.name }}</p>
        <p>{{ auth.session()?.role ?? 'OPERATOR' | roleLabel }}</p>
      </div>
    </ng-template>

    @if (navigating()) { <div class="progress-bar no-print" role="progressbar" aria-label="Loading page"></div> }
<div class="flex h-full overflow-hidden">
  <aside class="no-print hidden h-full shrink-0 self-start overflow-hidden bg-nav transition-[width] duration-300 ease-in-out lg:block"
    [class]="collapsed() ? 'lg:w-0' : 'lg:w-64'" [attr.inert]="collapsed() ? '' : null">
    <div class="flex h-full w-64 flex-col"><ng-container *ngTemplateOutlet="nav" /></div>
  </aside>

      @if (drawer()) {
        <div class="no-print fixed top-[var(--safe-top)] right-[var(--safe-right)] bottom-[var(--safe-bottom)] left-[var(--safe-left)] z-40 lg:hidden">
          <button type="button" class="fade-in absolute inset-0 bg-black/50" aria-label="Close menu" (click)="drawer.set(false)"></button>
          <aside class="drawer-in relative flex h-full w-72 max-w-[85%] flex-col bg-nav shadow-2xl"><ng-container *ngTemplateOutlet="nav" /></aside>
        </div>
      }

     <div class="flex min-h-0 min-w-0 flex-1 flex-col">
     <div #scrollArea class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
     <header class="no-print sticky top-0 z-30 flex items-center gap-2 border-b border-line bg-surface/90 px-4 py-2.5 backdrop-blur sm:px-6">
  <button type="button" class="btn btn-ghost -ml-2 px-2 lg:hidden" aria-label="Open menu" (click)="drawer.set(true)"><app-icon name="menu" /></button>
  <button type="button" class="btn btn-ghost -ml-2 hidden px-2 lg:inline-flex"
    [attr.aria-label]="collapsed() ? 'Show sidebar' : 'Hide sidebar'" [title]="collapsed() ? 'Show sidebar' : 'Hide sidebar'"
    (click)="toggleSidebar()"><app-icon name="menu" /></button>
  <a routerLink="/scan" class="btn btn-tape btn-sm"><app-icon name="scan" [size]="16" />Scan</a>
          <span class="flex-1"></span>

          <button type="button" (click)="sync.syncNow()" class="btn btn-ghost btn-sm gap-1.5" [title]="syncTitle()">
            @switch (sync.state()) {
              @case ('syncing') { <span class="inline-flex animate-spin"><app-icon name="refresh" [size]="16" /></span><span class="hidden sm:inline">Syncing</span> }
              @case ('offline') { <app-icon name="cloudoff" [size]="16" /><span class="hidden sm:inline">Saved on this device</span> }
              @case ('disabled') { <app-icon name="cloudoff" [size]="16" /><span class="hidden sm:inline">Sync off</span> }
              @case ('error') { <app-icon name="cloudoff" [size]="16" /><span class="text-bad">Sync error</span> }
              @case ('unauthorized') { <app-icon name="cloudoff" [size]="16" /><span class="text-warn">Sign in again</span> }
              @default { <app-icon name="cloud" [size]="16" /><span class="hidden sm:inline">Synced {{ sync.lastSync() | timeAgo }}</span> }
            }
            @if (sync.pending() > 0) { <span class="badge badge-warn">{{ sync.pending() }}</span> }
          </button>

          <button type="button" class="btn btn-ghost px-2" aria-label="Toggle dark mode" (click)="theme.toggle()"><app-icon name="moon" /></button>
          <button type="button" class="btn btn-ghost px-2" aria-label="Sign out" title="Sign out" (click)="logout()"><app-icon name="logout" /></button>
        </header>

        <main class="mx-auto w-full max-w-7xl p-4 sm:p-6 lg:p-8"><router-outlet /></main>
      </div>
      </div>
    </div>
    
  `,
})
export class ShellComponent {
  protected readonly auth = inject(AuthService);
  protected readonly sync = inject(SyncService);
  protected readonly settings = inject(SettingsService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);
  private readonly parcels = inject(ParcelService);
  private readonly scanner = inject(ScannerService);

  protected readonly drawer = signal(false);
  protected readonly navigating = signal(false);
  private readonly scrollArea = viewChild<ElementRef<HTMLElement>>('scrollArea');
  protected readonly items: NavItem[] = [
{ path: '/home', label: 'Home', icon: 'home',emoji: '🏠'  },
{ path: '/inbound', label: 'Inbound', icon: 'inbound',emoji: '📥' },
{ path: '/booking', label: 'Booking', icon: 'outbound',emoji: '📦' },
   { path: '/customers', label: 'Admin Panel', icon: 'user',emoji: '🧑‍💼' },
   { path: '/dial', label: 'Dial', icon: 'phone', emoji: '📞' },
    { path: '/scan', label: 'Scan', icon: 'scan',emoji: '📷' },
    { path: '/import', label: 'Import', icon: 'upload',emoji: '📊' },
    { path: '/reports', label: 'Reports', icon: 'chart',emoji: '📈' },
    { path: '/team', label: 'Team', icon: 'users', admin: true,emoji: '👥'  },
    { path: '/settings', label: 'Settings', icon: 'cog',emoji: '⚙️' },
  ];

  constructor() {
    this.sync.start();
    this.router.events.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((e) => {
      if (e instanceof NavigationStart) this.navigating.set(true);
      else if (e instanceof NavigationEnd || e instanceof NavigationCancel || e instanceof NavigationError) {
        this.navigating.set(false);
        if (e instanceof NavigationEnd) this.scrollArea()?.nativeElement.scrollTo({ top: 0 });
      }
    });
    this.scanner.start();
    this.scanner.scan$.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((code) => {
      const p = this.parcels.byAwb(code);
      if (p) void this.router.navigate(['/parcels', p.id]);
      else void this.router.navigate(['/scan'], { queryParams: { awb: code, t: Date.now() } });
    });
  }

  protected readonly collapsed = signal(localStorage.getItem('cd.sidebar') === 'hidden');

protected toggleSidebar(): void {
  const next = !this.collapsed();
  this.collapsed.set(next);
  localStorage.setItem('cd.sidebar', next ? 'hidden' : 'shown');
}

  protected syncTitle(): string {
    const e = this.sync.lastError();
    return e ? `Sync problem: ${e}` : 'Click to sync now';
  }

  protected logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
