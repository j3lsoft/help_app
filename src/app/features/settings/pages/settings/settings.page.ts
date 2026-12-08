import {
  ChangeDetectionStrategy,
  Component,
  inject,
} from '@angular/core';
import { Router } from '@angular/router';
import { NavController } from '@ionic/angular';
import { IonContent, IonIcon } from '@ionic/angular/standalone';
import { THEME_PREFERENCE_LABELS } from '@core/models/theme.model';
import { NotificationService } from '@core/services/notification.service';
import { ThemeService } from '@core/services/theme.service';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';
import { addIcons } from 'ionicons';
import {
  banOutline,
  chevronForwardOutline,
  contrastOutline,
  keyOutline,
  linkOutline,
  lockClosedOutline,
} from 'ionicons/icons';

@Component({
  selector: 'app-settings',
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonContent, IonIcon, BackHeaderComponent],
})
export class SettingsPage {
  private static readonly FALLBACK_URL = '/tabs/profile';

  readonly theme = inject(ThemeService);
  readonly preferenceLabels = THEME_PREFERENCE_LABELS;
  private readonly navCtrl = inject(NavController);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  constructor() {
    addIcons({
      banOutline,
      chevronForwardOutline,
      contrastOutline,
      keyOutline,
      linkOutline,
      lockClosedOutline,
    });
  }

  async goBack(): Promise<void> {
    try {
      if (await this.navCtrl.pop()) {
        return;
      }
      // Deep links can open this page without history: go to the known parent.
      await this.navigateOrReport(SettingsPage.FALLBACK_URL);
    } catch {
      await this.showNavigationError();
    }
  }

  async goTo(url: string): Promise<void> {
    try {
      await this.navigateOrReport(url);
    } catch {
      await this.showNavigationError();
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
}
