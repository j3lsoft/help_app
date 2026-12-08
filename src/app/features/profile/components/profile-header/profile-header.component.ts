import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { IonIcon } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { openOutline } from 'ionicons/icons';
import {
  getUserInitials,
  isValidUserImage,
} from '@shared/utils/user-display.utils';

@Component({
  selector: 'app-profile-header',
  templateUrl: './profile-header.component.html',
  styleUrls: ['./profile-header.component.scss'],
  imports: [NgOptimizedImage, IonIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfileHeaderComponent {
  name = input.required<string>();
  username = input<string>('');
  description = input<string>('');
  website = input<string>('');
  fullWebsiteUrl = input<string>('');
  profileImage = input.required<string>();
  postsCount = input.required<string | number>();
  followersCount = input.required<string | number>();
  followingCount = input.required<string | number>();

  /** Whether the viewer is followed by this profile; shown by the handle. */
  followsYou = input<boolean>(false);
  bioExpanded = signal(false);
  /** True only when the clamped bio actually hides text; measured after render. */
  bioOverflows = signal(false);
  private readonly bioRef = viewChild<ElementRef<HTMLElement>>('bio');
  private readonly resizeTick = signal(0);

  followersClick = output<void>();
  followingClick = output<void>();

  hasValidImage = computed(() => isValidUserImage(this.profileImage()));

  userInitials = computed(() => getUserInitials(this.name()));

  constructor() {
    addIcons({ openOutline });

    // Same contract as the feed text: a different bio must start collapsed, so
    // expansion never carries over to the profile that replaces this one.
    effect(() => {
      this.description();
      this.bioExpanded.set(false);
    });

    // Re-measure on width changes: a bio that fits on a wide screen can be
    // clamped on a phone, and the toggle must follow the real overflow instead
    // of a character-count guess.
    const onResize = () => this.resizeTick.update((tick) => tick + 1);
    window.addEventListener('resize', onResize);
    inject(DestroyRef).onDestroy(() =>
      window.removeEventListener('resize', onResize)
    );

    afterRenderEffect(() => {
      this.description();
      this.resizeTick();
      const bio = this.bioRef()?.nativeElement;
      if (!bio || this.bioExpanded()) {
        this.bioOverflows.set(false);
        return;
      }
      this.bioOverflows.set(bio.scrollHeight > bio.clientHeight + 1);
    });
  }

  expandBio(): void {
    this.bioExpanded.set(true);
    // The toggle unmounts on expand; move focus to the bio so keyboard and
    // screen-reader users keep their position instead of falling back to body.
    this.bioRef()?.nativeElement.focus();
  }
}
