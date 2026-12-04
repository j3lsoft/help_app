import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { IonIcon, IonImg, IonText } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  bookmark,
  bookmarkOutline,
  chatboxEllipsesOutline,
  ellipsisVertical,
  expandOutline,
  heart,
  heartOutline,
  imagesOutline,
  shareOutline,
} from 'ionicons/icons';
import { NotificationService } from '@core/services/notification.service';
import { ImageLightboxComponent } from '@shared/components/image-lightbox/image-lightbox.component';
import { PostMediaCarouselComponent } from '@shared/components/post-media-carousel/post-media-carousel.component';
import { ExpandableTextComponent } from '@shared/components/expandable-text/expandable-text.component';
import { ShortNumberPipe } from '@shared/pipes/short-number.pipe';
import { TimeAgoPipe } from '@shared/pipes/time-ago.pipe';
import { Post } from '@features/posts/models/post-view.model';
import { buildPostDetailUrl } from '@features/posts/utils/post-detail-url.util';
import { sharePostLink } from '@features/posts/utils/share-post.util';
import { EngagementStore } from '@features/posts/services/engagement.store';

/**
 * The card is deep: it renders one Post and owns the interactions every list
 * shares — like/save through the engagement store, detail navigation (with the
 * tapped image pinned and the comments section targeted), hashtag navigation
 * and sharing. The hosts bind `[post]` and nothing else, except `userClick`,
 * the one event whose meaning depends on where the card lives: the author's
 * profile is already on screen in the profile pages, so opening it again is
 * their call, not the card's.
 */
@Component({
  selector: 'app-post-card',
  standalone: true,
  imports: [
    IonImg,
    IonText,
    IonIcon,
    ExpandableTextComponent,
    ImageLightboxComponent,
    PostMediaCarouselComponent,
    ShortNumberPipe,
    TimeAgoPipe,
  ],
  templateUrl: './post-card.component.html',
  styleUrls: ['./post-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCardComponent {
  post = input.required<Post>();
  userClick = output<string>();

  private readonly router = inject(Router);
  private readonly engagement = inject(EngagementStore);
  private readonly notification = inject(NotificationService);

  /**
   * Lightbox state. The card owns it: the Post's own media is part of how the
   * card presents that Post, so the pages do not have to wire a fourth copy of
   * the viewer. Opened from the media's expand button, not from a media tap.
   */
  readonly viewerOpen = signal(false);
  readonly viewerIndex = signal(0);

  /** Current media to open the viewer on; `undefined` for text-only Posts. */
  private readonly carousel = viewChild(PostMediaCarouselComponent);

  readonly authorInitial = computed(() => {
    const name = (this.post().userName ?? '').trim();
    return (name.charAt(0) || '•').toUpperCase();
  });

  /** Tapping anywhere but the media opens the post detail. */
  openPost(): void {
    this.router.navigateByUrl(buildPostDetailUrl(this.post().id));
  }

  /**
   * Tapping the masthead offers the author's profile. The route resolves
   * `user-profile/:username` by handle, so the emitted value is `username`
   * (never the display name); an empty block has nowhere to go.
   */
  onAuthorClick(event: Event): void {
    event.stopPropagation();
    const username = this.post().username;
    if (username) {
      this.userClick.emit(username);
    }
  }

  /** The comment action lands on the detail's comments section (`?comments=1`). */
  openComments(): void {
    this.router.navigateByUrl(
      buildPostDetailUrl(this.post().id, undefined, 'comments')
    );
  }

  /** A deliberate tap on one image opens the detail pinned to that image. */
  activateMedia(imageIndex: number): void {
    this.router.navigateByUrl(buildPostDetailUrl(this.post().id, imageIndex));
  }

  /** Tapping a hashtag token in the content opens its tag page. */
  goToHashtag(tag: string): void {
    void this.router.navigate(['/hashtag', tag]);
  }

  /** A Mention navigates by the read-time Username, like the author masthead. */
  goToMention(username: string): void {
    if (username) {
      void this.router.navigate(['/user-profile', username]);
    }
  }

  toggleLike(): void {
    this.engagement.toggleLike(this.post());
  }

  toggleSave(): void {
    this.engagement.toggleSave(this.post());
  }

  async share(): Promise<void> {
    const post = this.post();
    await sharePostLink({
      url: new URL(buildPostDetailUrl(post.id), document.baseURI).href,
      title: post.userName,
      text: post.aboutPost || undefined,
      notification: this.notification,
    });
  }

  openViewer(index: number): void {
    if (this.post().postImages.length === 0) {
      return;
    }
    this.viewerIndex.set(index);
    this.viewerOpen.set(true);
  }

  /** Opens the viewer on the image the carousel is currently showing. */
  openViewerFromCarousel(): void {
    this.openViewer(this.carousel()?.activeIndex() ?? 0);
  }

  closeViewer(): void {
    this.viewerOpen.set(false);
  }

  onCardKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' && event.key !== ' ') {
      return;
    }
    event.preventDefault();
    this.openPost();
  }

  constructor() {
    addIcons({
      heart,
      heartOutline,
      chatboxEllipsesOutline,
      bookmark,
      bookmarkOutline,
      shareOutline,
      ellipsisVertical,
      expandOutline,
      imagesOutline,
    });
  }
}
