import { Routes } from '@angular/router';
import { ForestSanctuaryPageComponent } from './pages/forest-sanctuary.page';
import { adminGuard } from './core/admin.guard';

export const routes: Routes = [
  {
    path: '',
    component: ForestSanctuaryPageComponent,
  },
  {
    path: 'admin',
    loadComponent: () =>
      import('./pages/admin-console.page').then((m) => m.AdminConsolePageComponent),
    canActivate: [adminGuard],
  },
  {
    path: 'invite/:code',
    component: ForestSanctuaryPageComponent,
  },
  {
    path: 'magic-login',
    component: ForestSanctuaryPageComponent,
  },
  {
    path: '**',
    redirectTo: '',
  },
];
