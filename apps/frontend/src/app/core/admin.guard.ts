import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

export const adminGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (!auth.token()) {
    return router.createUrlTree(['/']);
  }

  // Profil & Rollenstatus aktuell vom Backend abrufen
  await auth.refreshMe();

  if (auth.canAccessAdmin()) {
    return true;
  }

  return router.createUrlTree(['/']);
};
