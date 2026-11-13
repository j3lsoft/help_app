import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { AppError } from '@core/models/app-error.model';
import { LoggerService } from '@core/services/logger.service';
import { isAppError, toAppError } from '@core/utils/app-error.utils';
import {
  catchSocialError,
  followActionContext,
} from '../../utils/social-page-error.utils';
import {
  IonButton,
  IonContent,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRefresher,
  IonRefresherContent,
  IonText,
  NavController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';
import { FollowButtonComponent } from '@shared/components/follow-button/follow-button.component';
import { ImageLightboxComponent } from '@shared/components/image-lightbox/image-lightbox.component';
import { ProfileHeaderComponent } from '@features/profile/components/profile-header/profile-header.component';
import { ProfileMediaGridComponent } from '@features/profile/components/profile-media-grid/profile-media-grid.component';
import { ProfileSkeletonComponent } from '@features/profile/components/profile-skeleton/profile-skeleton.component';
import { ProfileTabsComponent } from '@features/profile/components/profile-tabs/profile-tabs.component';
import { PostCardComponent } from '@features/home/components/post-card/post-card.component';
import { Post } from '@features/posts/models/post-view.model';
import { addIcons } from 'ionicons';
import { chevronBack } from 'ionicons/icons';
import { catchError, map, of, switchMap } from 'rxjs';
import { ErrorFacade } from 'src/app/core/errors/facades/error.facade';
import { PROFILE_ERROR_MAP } from '../../errors/profile-error.config';
import { ProfileService } from '../../services/profile.service';
import { RelationshipService } from '../../services/relationship.service';
import { PostsApiService } from '@features/posts/services/posts-api.service';
import { EngagementStore } from '@features/posts/services/engagement.store';
import { buildPostDetailUrl } from '@features/posts/utils/post-detail-url.util';
import { ProfileTab } from '../../models/profile-tab.model';
import { createProfilePostsList } from '../../posts-list/create-profile-posts-list';
import {
  normalizeWebsiteUrl,
  stripWebsiteProtocol,
} from '../../utils/website-url.utils';

@Component({
  selector: 'app-user-profile',
  templateUrl: './user-profile.page.html',
  styleUrls: ['./user-profile.page.scss'],
  imports: [
    IonButton,
    IonContent,
    IonText,
    IonRefresher,
    IonRefresherContent,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    BackHeaderComponent,
    ProfileHeaderComponent,
    ProfileSkeletonComponent,
    ProfileTabsComponent,
    ProfileMediaGridComponent,
    PostCardComponent,
    ImageLightboxComponent,
    FollowButtonComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UserProfilePage implements ViewWillEnter, OnDestroy {
  private readonly navCtrl = inject(NavController);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly logger = inject(LoggerService);
  private readonly profileService = inject(ProfileService);
  private readonly errorFacade = inject(ErrorFacade);
  private readonly relationships = inject(RelationshipService);
  private readonly postsApi = inject(PostsApiService);
  private readonly engagement = inject(EngagementStore);

  private readonly profileLoadError = signal<AppError | null>(null);

  private readonly userProfileResource = rxResource({
    stream: () =>
      this.route.paramMap.pipe(
        map((params) => params.get('username') || ''),
        switchMap((username: string) => {
          this.profileLoadError.set(null);
          if (!username) {
            return of(null);
          }
          return this.profileService.getPublicProfile(username).pipe(
            catchError((error: unknown) => {
              const appError = toAppError(error);
              this.profileLoadError.set(appError);
              // Rendered inline (see `profileErrorMessage`): no second toast.
              throw appError;
            }),
          );
        }),
      ),
  });

  readonly isLoadingProfile = computed(() =>
    this.userProfileResource.isLoading(),
  );

  readonly profile = computed(
    () =>
      (this.profileLoadError()
        ? null
        : this.userProfileResource.value()) ?? null,
  );

  readonly profileError = computed(() => this.profileLoadError());

  readonly isProfileNotFound = computed(() => {
    const error = this.profileError();
    return isAppError(error) && error.status === 404;
  });

  readonly profileErrorMessage = computed(() => {
    if (this.isProfileNotFound()) {
      return 'User not found.';
    }
    const error = this.profileError();
    return error
      ? this.errorFacade.getMessage(error, PROFILE_ERROR_MAP['profile'])
      : 'Failed to load profile. Please try again.';
  });

  private readonly profileId = computed(() => this.profile()?.id ?? null);

  private readonly relationshipRef = computed(() => {
    const userId = this.profileId();
    return userId ? this.relationships.relationship(userId) : null;
  });

  readonly followsYou = computed(
    () => this.relationshipRef()?.().followsYou ?? false,
  );

  readonly isFollowing = computed(
    () => this.relationshipRef()?.().isFollowing ?? false,
  );

  readonly isTogglingFollow = computed(
    () => this.relationshipRef()?.().isToggling ?? false,
  );

  private readonly countsRef = computed(() => {
    const userId = this.profileId();
    return userId ? this.relationships.counts(userId) : null;
  });

  readonly followerCount = computed(
    () => this.countsRef()?.().followerCount ?? 0,
  );

  readonly followingCount = computed(
    () => this.countsRef()?.().followingCount ?? 0,
  );

  private readonly postsList = createProfilePostsList({
    source: 'profile-posts',
    getOwnerId: () => this.profileId(),
    author: () => this.profile(),
    fetchPage: (userId, cursor) =>
      this.postsApi.getUserPosts(userId, { cursor, includeTotal: true }),
    withMedia: true,
  });

  readonly posts = this.postsList.posts;
  readonly postsCount = this.postsList.postsCount;
  readonly postsNotFound = this.postsList.notFound;
  readonly isLoadingPosts = this.postsList.isLoading;
  readonly hasMorePosts = this.postsList.hasMore;
  readonly mediaItems = this.postsList.mediaItems;
  readonly mediaUrls = this.postsList.mediaUrls;
  readonly viewerOpen = this.postsList.viewerOpen;
  readonly viewerIndex = this.postsList.viewerIndex;

  readonly activeTab = signal<ProfileTab>('posts');

  fullWebsiteUrl = computed(() =>
    normalizeWebsiteUrl(this.profile()?.website),
  );

  stripWebsite = (url: string | null | undefined): string =>
    stripWebsiteProtocol(url);

  constructor() {
    addIcons({ chevronBack });

    effect(() => {
      const profile = this.profile();
      if (!profile) {
        return;
      }
      // The store's own signals are written here; keep them out of the effect's
      // dependency graph so priming cannot retrigger this effect.
      untracked(() => {
        this.relationships.prime(profile.id, {
          isFollowing: profile.relationship?.isFollowing ?? false,
          followsYou: profile.relationship?.followsYou ?? false,
        });
        this.relationships
          .load(profile.id)
          .pipe(catchSocialError(this.errorFacade, 'follow-counts'))
          .subscribe();
      });
    });

    effect(() => {
      const userId = this.profileId();
      if (userId) {
        this.postsList.loadFirst();
      }
    });
  }

  loadMorePosts(event: CustomEvent): void {
    this.postsList.loadMore(() =>
      (event.target as unknown as { complete: () => void }).complete(),
    );
  }

  goBack() {
    this.navCtrl.back();
  }

  goTo(screen: string) {
    this.router.navigateByUrl(screen);
  }

  goToFollowers() {
    const profile = this.profile();
    if (profile) {
      this.router.navigateByUrl(`followers/${profile.id}`);
    }
  }

  goToFollowings() {
    const profile = this.profile();
    if (profile) {
      this.router.navigateByUrl(`followings/${profile.id}`);
    }
  }

  ionViewWillEnter(): void {
    // Re-entering after viewing a Post detail: refresh in place. The `effect`
    // above handles the first load once `profileId` resolves.
    this.postsList.refresh();
  }

  handleRefresh(event: CustomEvent) {
    this.userProfileResource.reload();
    this.postsList.refresh();
    setTimeout(
      () => (event.target as unknown as { complete: () => void }).complete(),
      600,
    );
  }

  retryProfile() {
    this.userProfileResource.reload();
    this.postsList.loadFirst();
  }

  ngOnDestroy() {
    this.postsList.destroy();
  }

  onTabChange(tab: ProfileTab) {
    this.activeTab.set(tab);
  }

  openMedia(index: number) {
    this.postsList.openViewer(index);
  }

  closeViewer() {
    this.postsList.closeViewer();
  }

  handlePostLike(post: Post) {
    this.engagement.toggleLike(post);
  }

  handlePostSave(post: Post) {
    this.engagement.toggleSave(post);
  }

  goToPostDetail(postId: string, imageIndex?: number) {
    if (postId) {
      this.router.navigateByUrl(buildPostDetailUrl(postId, imageIndex));
    }
  }

  goToHashtag(tag: string) {
    this.router.navigate(['/hashtag', tag]);
  }

  toggleFollow() {
    const profile = this.profile();
    if (!profile || this.isTogglingFollow()) return;

    const wasFollowing = this.isFollowing();
    this.relationships
      .toggle(profile.id)
      .pipe(
        catchSocialError(
          this.errorFacade,
          followActionContext(wasFollowing),
        ),
      )
      .subscribe();
  }
}
