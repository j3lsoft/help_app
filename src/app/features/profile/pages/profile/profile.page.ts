import {
  ChangeDetectionStrategy,
  Component,
  OnDestroy,
  computed,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AppError } from '@core/models/app-error.model';
import { LoggerService } from '@core/services/logger.service';
import { toAppError } from '@core/utils/app-error.utils';
import { AuthService } from '@features/auth/services/auth.service';
import { PostCardComponent } from '@features/home/components/post-card/post-card.component';
import { Post } from '@features/posts/models/post-view.model';
import { FeedService } from '@features/home/services/feed.service';
import { ProfileHeaderComponent } from '@features/profile/components/profile-header/profile-header.component';
import { ProfileMediaGridComponent } from '@features/profile/components/profile-media-grid/profile-media-grid.component';
import { ProfileSkeletonComponent } from '@features/profile/components/profile-skeleton/profile-skeleton.component';
import { ProfileTabsComponent } from '@features/profile/components/profile-tabs/profile-tabs.component';
import { ProfileService } from '@features/profile/services/profile.service';
import { RelationshipService } from '@features/profile/services/relationship.service';
import { projectProfilePosts } from '@features/profile/utils/profile-post-projection';
import { createLikedPostsLoader } from '../../utils/liked-posts.loader';
import { createSavedPostsLoader } from '../../utils/saved-posts.loader';
import { toPostView } from '@features/posts/adapters/post-view.adapter';
import { applyPostOverrides } from '@features/posts/utils/post-overrides.util';
import { LikesApiService } from '@features/posts/services/likes-api.service';
import { SavesApiService } from '@features/posts/services/saves-api.service';
import { buildPostDetailUrl } from '@features/posts/utils/post-detail-url.util';
import { PostsApiService } from '@features/posts/services/posts-api.service';
import { EngagementStore } from '@features/posts/services/engagement.store';
import { ImageLightboxComponent } from '@shared/components/image-lightbox/image-lightbox.component';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonMenuButton,
  IonRefresher,
  IonRefresherContent,
  IonText,
  NavController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { TopBarComponent } from '@shared/components/top-bar/top-bar.component';
import { catchError } from 'rxjs';
import { ErrorFacade } from 'src/app/core/errors/facades/error.facade';
import { PROFILE_ERROR_MAP } from '../../errors/profile-error.config';
import { ProfileTab } from '../../models/profile-tab.model';
import { createProfilePostsLoader } from '../../utils/profile-posts.loader';
import {
  toProfileHeaderViewModel,
  toProfileMedia,
} from '../../utils/profile-view.utils';
import { catchSocialError } from '../../utils/social-page-error.utils';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrls: ['./profile.page.scss'],
  imports: [
    TopBarComponent,
    IonButtons,
    IonMenuButton,
    IonContent,
    IonText,
    IonButton,
    IonRefresher,
    IonRefresherContent,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    ProfileHeaderComponent,
    ProfileSkeletonComponent,
    ProfileTabsComponent,
    ProfileMediaGridComponent,
    PostCardComponent,
    ImageLightboxComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProfilePage implements ViewWillEnter, OnDestroy {
  private navCtrl = inject(NavController);
  private router = inject(Router);
  private logger = inject(LoggerService);
  private authService = inject(AuthService);
  private profileService = inject(ProfileService);
  private relationships = inject(RelationshipService);
  private postsApi = inject(PostsApiService);
  private likesApi = inject(LikesApiService);
  private savesApi = inject(SavesApiService);
  private feed = inject(FeedService);
  private readonly engagement = inject(EngagementStore);
  private readonly errorFacade = inject(ErrorFacade);

  private readonly postsLoader = createProfilePostsLoader({
    fetchPage: (userId, cursor) =>
      this.postsApi.getUserPosts(userId, { cursor, includeTotal: true }),
    logger: this.logger,
  });

  private readonly likesLoader = createLikedPostsLoader({
    fetchPage: (cursor) => this.likesApi.getLikedPosts({ cursor }),
    logger: this.logger,
  });

  private readonly savedLoader = createSavedPostsLoader({
    fetchPage: (cursor) => this.savesApi.getSavedPosts({ cursor }),
    logger: this.logger,
  });

  readonly profilePosts = this.postsLoader.posts;
  readonly isLoadingPosts = this.postsLoader.isLoading;
  readonly hasMorePosts = this.postsLoader.hasMore;
  readonly postsNotFound = this.postsLoader.notFound;
  readonly postsCount = this.postsLoader.postsCount;

  readonly isLoadingLikedPosts = this.likesLoader.isLoading;
  readonly hasMoreLikedPosts = this.likesLoader.hasMore;

  readonly isLoadingSavedPosts = this.savedLoader.isLoading;
  readonly hasMoreSavedPosts = this.savedLoader.hasMore;

  readonly activeTab = signal<ProfileTab>('posts');
  /** The Likes/Saved tabs load their own private data sources. */
  private readonly isLikesTab = computed(() => this.activeTab() === 'likes');
  private readonly isSavedTab = computed(() => this.activeTab() === 'saved');
  readonly viewerOpen = signal(false);
  readonly viewerIndex = signal(0);

  readonly postCards = computed<Post[]>(() => {
    const author = this.authService.currentUser();
    return projectProfilePosts({
      dtos: this.profilePosts(),
      author,
      authorId: author?.id ?? null,
      createdPosts: this.feed.createdPosts(),
      overrides: this.feed.overrides(),
    });
  });

  /** Liked posts of the Viewer, projected with the shared engagement overlay. */
  readonly likedCards = computed<Post[]>(() => {
    const author = this.authService.currentUser();
    const overrides = this.feed.overrides();
    return this.likesLoader
      .posts()
      .map((dto) => applyPostOverrides(toPostView(dto, { author }), overrides))
      .filter((post): post is Post => post !== null);
  });

  /**
   * Saved posts of the Viewer, projected with the shared engagement overlay.
   * The server only returns posts the Viewer currently has saved, so an item
   * the Viewer un-saves from this very list (its overlay save flag goes
   * `false`, rolled back on failure) disappears immediately and reappears on
   * rollback or on the next authoritative read.
   */
  readonly savedCards = computed<Post[]>(() => {
    const author = this.authService.currentUser();
    const overrides = this.feed.overrides();
    return this.savedLoader
      .posts()
      .map((dto) => applyPostOverrides(toPostView(dto, { author }), overrides))
      .filter(
        (post): post is Post => post !== null && post.postSaved !== false,
      );
  });

  private readonly media = computed(() => {
    const removed = this.feed.overrides().removedIds;
    return toProfileMedia(
      this.profilePosts().filter((dto) => !removed.has(dto.id)),
    );
  });
  readonly mediaItems = computed(() => this.media().items);
  readonly mediaUrls = computed(() => this.media().urls);

  private readonly profileLoadError = signal<AppError | null>(null);

  private readonly profileResource = rxResource({
    stream: () => {
      this.profileLoadError.set(null);
      return this.profileService.getMyProfile().pipe(
        catchError((error: unknown) => {
          const appError = toAppError(error);
          this.profileLoadError.set(appError);
          this.errorFacade.handle(appError, PROFILE_ERROR_MAP['profile']);
          throw appError;
        }),
      );
    },
  });

  isLoadingProfile = computed(() => this.profileResource.isLoading());

  profileErrorMessage = computed(() => {
    const error = this.profileLoadError();
    return error
      ? this.errorFacade.getMessage(error, PROFILE_ERROR_MAP['profile'])
      : 'Failed to load profile. Please try again.';
  });

  userProfile = computed(() => {
    const authUser = this.authService.currentUser();
    const fullProfile = this.profileService.currentProfile();
    // `currentProfile` is the source of truth; `AuthUser` is only an
    // optimistic fallback so the header renders while `/me` loads.
    const source = fullProfile ?? authUser;

    if (!source) return null;

    const counts = this.relationships.counts(source.id)();
    return toProfileHeaderViewModel({
      source,
      fullProfile,
      followerCount: counts.followerCount,
      followingCount: counts.followingCount,
      postsCount: this.postsCount(),
    });
  });

  ionViewWillEnter() {
    const userId = this.authService.currentUser()?.id;
    if (!userId) return;

    this.relationships
      .load(userId)
      .pipe(catchSocialError(this.errorFacade, 'follow-counts'))
      .subscribe();

    this.postsLoader.refresh(userId);
    if (this.isLikesTab()) {
      this.likesLoader.refresh();
    }
    if (this.isSavedTab()) {
      this.savedLoader.refresh();
    }
  }

  loadMorePosts(event: CustomEvent) {
    const complete = () =>
      (event.target as unknown as { complete: () => void }).complete();
    if (this.isLikesTab()) {
      this.likesLoader.loadMore(complete);
      return;
    }
    if (this.isSavedTab()) {
      this.savedLoader.loadMore(complete);
      return;
    }
    const userId = this.authService.currentUser()?.id;
    if (!userId) {
      complete();
      return;
    }
    this.postsLoader.loadMore(userId, complete);
  }

  handleRefresh(event: CustomEvent) {
    const userId = this.authService.currentUser()?.id;
    if (userId) {
      this.relationships
        .load(userId)
        .pipe(catchSocialError(this.errorFacade, 'follow-counts'))
        .subscribe();
      this.postsLoader.refresh(userId);
      if (this.isLikesTab()) {
        this.likesLoader.refresh();
      }
      if (this.isSavedTab()) {
        this.savedLoader.refresh();
      }
    }
    this.profileResource.reload();
    setTimeout(
      () => (event.target as unknown as { complete: () => void }).complete(),
      600,
    );
  }

  retryProfile() {
    this.profileResource.reload();
    const userId = this.authService.currentUser()?.id;
    if (userId) {
      this.postsLoader.loadFirst(userId);
    }
  }

  ngOnDestroy() {
    this.postsLoader.destroy();
    this.likesLoader.destroy();
    this.savedLoader.destroy();
  }

  onTabChange(tab: ProfileTab) {
    const openingLikes = tab === 'likes' && this.activeTab() !== 'likes';
    const openingSaved = tab === 'saved' && this.activeTab() !== 'saved';
    this.activeTab.set(tab);
    if (openingLikes) {
      this.likesLoader.loadFirst();
    }
    if (openingSaved) {
      this.savedLoader.loadFirst();
    }
  }

  openMedia(index: number) {
    if (this.mediaUrls().length === 0) return;
    this.viewerIndex.set(index);
    this.viewerOpen.set(true);
  }

  closeViewer() {
    this.viewerOpen.set(false);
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

  goBack() {
    this.navCtrl.back();
  }

  goTo(screen: string) {
    this.router.navigateByUrl(screen);
  }

  goToFollowers() {
    const userId = this.authService.currentUser()?.id;
    if (userId) {
      this.router.navigateByUrl(`followers/${userId}`);
    }
  }

  goToFollowings() {
    const userId = this.authService.currentUser()?.id;
    if (userId) {
      this.router.navigateByUrl(`followings/${userId}`);
    }
  }
}
