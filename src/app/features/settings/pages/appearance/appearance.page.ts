import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { NavController } from '@ionic/angular';
import { IonContent } from '@ionic/angular/standalone';
import {
  THEME_PREFERENCE_LABELS,
  ThemePreference,
} from '@core/models/theme.model';
import { NotificationService } from '@core/services/notification.service';
import { ThemeService } from '@core/services/theme.service';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';

const THEME_ORDER: readonly ThemePreference[] = ['system', 'light', 'dark'];

@Component({
  selector: 'app-appearance',
  templateUrl: './appearance.page.html',
  styleUrls: ['./appearance.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonContent, BackHeaderComponent],
})
export class AppearancePage {
  private static readonly FALLBACK_URL = '/settings';

  readonly theme = inject(ThemeService);
  readonly themeAnnouncement = signal('');
  readonly themeOptions: ReadonlyArray<{
    value: ThemePreference;
    label: string;
  }> = THEME_ORDER.map((value) => ({
    value,
    label: THEME_PREFERENCE_LABELS[value],
  }));
  private readonly navCtrl = inject(NavController);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  async goBack(): Promise<void> {
    try {
      if (await this.navCtrl.pop()) {
        return;
      }
      // Deep links can open this page without history: go to the known parent.
      await this.navigateOrReport(AppearancePage.FALLBACK_URL);
    } catch {
      await this.showNavigationError();
    }
  }

  async onPreferenceChange(preference: ThemePreference): Promise<void> {
    try {
      await this.theme.setPreference(preference);
      // Announce only after the preference was saved, never on each render.
      this.themeAnnouncement.set(
        `Theme set to ${THEME_PREFERENCE_LABELS[preference]}`
      );
    } catch {
      await this.showPreferenceError();
    }
  }

  private async navigateOrReport(url: string): Promise<void> {
    const navigated = await this.router.navigateByUrl(url);
    if (!navigated) {
      await this.showNavigationError();
    }
  }

  private async showNavigationError(): Promise<void> {
    try {
      await this.notifications.showError(
        'Could not open that page. Please try again.'
      );
    } catch {
      // A failed toast must not surface as an unhandled rejection.
    }
  }

  private async showPreferenceError(): Promise<void> {
    try {
      await this.notifications.showError(
        'Could not save your appearance preference. Please try again.'
      );
    } catch {
      // A failed toast must not surface as an unhandled rejection.
    }
  }
}
