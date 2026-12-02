import { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: 'login', canActivate: [guestGuard], loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent) },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell.component').then((m) => m.ShellComponent),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
     { path: 'dashboard', redirectTo: 'home' },
      { path: 'home', title: 'Home', loadComponent: () => import('./features/dashboard/dashboard.component').then((m) => m.DashboardComponent) },
     { path: 'inbound', title: 'Inbound parcels', data: { direction: 'INBOUND' }, loadComponent: () => import('./features/parcels/parcel-list.component').then((m) => m.ParcelListComponent) },
     { path: 'outbound', redirectTo: 'booking' },
     { path: 'dial', title: 'Dial', loadComponent: () => import('./features/dial/dial.component').then((m) => m.DialComponent) },
    { path: 'booking', title: 'Booking parcels', data: { direction: 'OUTBOUND' }, loadComponent:  () => import('./features/parcels/parcel-list.component').then((m) => m.ParcelListComponent) },
      { path: 'tracking', title: 'Tracking', loadComponent: () => import('./features/tracking/tracking.component').then((m) => m.TrackingComponent) },
      { path: 'parcels/new', title: 'New parcel', loadComponent: () => import('./features/parcels/parcel-form.component').then((m) => m.ParcelFormComponent) },
      { path: 'parcels/:id/edit', title: 'Edit parcel', loadComponent: () => import('./features/parcels/parcel-form.component').then((m) => m.ParcelFormComponent) },
      { path: 'parcels/:id', title: 'Parcel', loadComponent: () => import('./features/parcels/parcel-detail.component').then((m) => m.ParcelDetailComponent) },
      { path: 'scan', title: 'Scan', loadComponent: () => import('./features/scan/scan.component').then((m) => m.ScanComponent) },
   { path: 'customers', title: 'Admin Panel', loadComponent: () => import('./features/customers/customers.component').then((m) => m.CustomersComponent) },
      { path: 'overdue', title: 'Overdue parcels', loadComponent: () => import('./features/overdue/overdue.component').then((m) => m.OverdueComponent) },
      { path: 'import', title: 'Import', loadComponent: () => import('./features/import/import.component').then((m) => m.ImportComponent) },
      { path: 'reports', title: 'Reports', loadComponent: () => import('./features/reports/reports.component').then((m) => m.ReportsComponent) },
      { path: 'team', title: 'Team', canActivate: [adminGuard], loadComponent: () => import('./features/team/team.component').then((m) => m.TeamComponent) },
      { path: 'settings', title: 'Settings', loadComponent: () => import('./features/settings/settings.component').then((m) => m.SettingsComponent) },
    ],
  },
  { path: '**', redirectTo: '' },
];
