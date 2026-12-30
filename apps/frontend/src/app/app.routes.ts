import { Routes } from '@angular/router';
import { ForestSanctuaryPageComponent } from './pages/forest-sanctuary.page';

export const routes: Routes = [
  {
    path: '',
    component: ForestSanctuaryPageComponent,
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
