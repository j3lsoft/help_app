import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { IonIcon, IonSegment, IonSegmentButton } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  bookmarkOutline,
  gridOutline,
  heartOutline,
  imagesOutline,
} from 'ionicons/icons';
import type { ProfileTab } from '../../models/profile-tab.model';

@Component({
  selector: 'app-profile-tabs',
  templateUrl: './profile-tabs.component.html',
  styleUrls: ['./profile-tabs.component.scss'],
  imports: [IonSegment, IonSegmentButton, IonIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileTabsComponent {
  selectedTab = input.required<ProfileTab>();
  /**
   * The liked posts list is private to the authenticated viewer, so only the
   * own profile shows the tab.
   */
  showLikes = input(false);
  /**
   * Same privacy as Likes: saved posts only exist for the authenticated
   * viewer, so only the own profile shows the tab.
   */
  showSaved = input(false);
  tabChange = output<ProfileTab>();

  constructor() {
    addIcons({ gridOutline, heartOutline, imagesOutline, bookmarkOutline });
  }

  onTabChange(event: CustomEvent) {
    this.tabChange.emit(event.detail.value as ProfileTab);
  }
}
