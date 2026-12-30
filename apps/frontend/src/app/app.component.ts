import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ForestBackdropComponent } from './components/forest-backdrop.component';

@Component({
  selector: 'mj-root',
  standalone: true,
  imports: [RouterOutlet, ForestBackdropComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <mj-forest-backdrop />
    <router-outlet />
  `,
})
export class AppComponent {}
