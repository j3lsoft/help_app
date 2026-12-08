import { Routes } from '@angular/router';

export const SETTINGS_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () =>
      import('./pages/settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    // The drawer and old deep links still point at /settings/security.
    path: 'security',
    redirectTo: '/settings',
    pathMatch: 'full',
  },
  {
    path: 'appearance',
    loadComponent: () =>
      import('./pages/appearance/appearance.page').then(
        (m) => m.AppearancePage
      ),
  },
  {
    path: 'change-password',
    loadComponent: () =>
      import('./pages/change-password/change-password.page').then(
        (m) => m.ChangePasswordPage
      ),
  },
];
