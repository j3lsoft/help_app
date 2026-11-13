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
import { ProfileHeaderComponent } from '@features/profile/components/profile-header/profile-header.component';
import { ProfileMediaGridComponent } from '@features/profile/components/profile-media-grid/profile-media-grid.component';
import { ProfileSkeletonComponent } from '@features/profile/components/profile-skeleton/profile-skeleton.component';
import { ProfileTabsComponent } from '@features/profile/components/profile-tabs/profile-tabs.component';
import { ProfileService } from '@features/profile/services/profile.service';
import { RelationshipService } from '@features/profile/services/relationship.service';
import { createProfilePostsList } from '../../posts-list/create-profile-posts-list';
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
import {
  toProfileHeaderViewModel,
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
  private readonly engagement = inject(EngagementStore);
  private readonly errorFacade = inject(ErrorFacade);

  private readonly postsList = createProfilePostsList({
    source: 'profile-posts',
    getOwnerId: () => this.authService.currentUser()?.id ?? null,
    author: () => this.authService.currentUser(),
    fetchPage: (userId, cursor) =>
      this.postsApi.getUserPosts(userId, { cursor, includeTotal: true }),
    withMedia: true,
  });

  private readonly likesList = createProfilePostsList({
    source: 'liked-posts',
    author: () => this.authService.currentUser(),
    fetchPage: (cursor) => this.likesApi.getLikedPosts({ cursor }),
  });

  private readonly savedList = createProfilePostsList({
    source: 'saved-posts',
    author: () => this.authService.currentUser(),
    fetchPage: (cursor) => this.savesApi.getSavedPosts({ cursor }),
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

  readonly likedCards = this.likesList.posts;
  readonly isLoadingLikedPosts = this.likesList.isLoading;
  readonly hasMoreLikedPosts = this.likesList.hasMore;

  readonly savedCards = this.savedList.posts;
  readonly isLoadingSavedPosts = this.savedList.isLoading;
  readonly hasMoreSavedPosts = this.savedList.hasMore;

  readonly activeTab = signal<ProfileTab>('posts');
  /** The Likes/Saved tabs load their own private data sources. */
  private readonly isLikesTab = computed(() => this.activeTab() === 'likes');
  private readonly isSavedTab = computed(() => this.activeTab() === 'saved');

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

    this.postsList.refresh();
    if (this.isLikesTab()) {
      this.likesList.refresh();
    }
    if (this.isSavedTab()) {
      this.savedList.refresh();
    }
  }

  loadMorePosts(event: CustomEvent) {
    const complete = () =>
      (event.target as unknown as { complete: () => void }).complete();
    if (this.isLikesTab()) {
      this.likesList.loadMore(complete);
      return;
    }
    if (this.isSavedTab()) {
      this.savedList.loadMore(complete);
      return;
    }
    this.postsList.loadMore(complete);
  }

  handleRefresh(event: CustomEvent) {
    const userId = this.authService.currentUser()?.id;
    if (userId) {
      this.relationships
        .load(userId)
        .pipe(catchSocialError(this.errorFacade, 'follow-counts'))
        .subscribe();
    }
    this.postsList.refresh();
    if (this.isLikesTab()) {
      this.likesList.refresh();
    }
    if (this.isSavedTab()) {
      this.savedList.refresh();
    }
    this.profileResource.reload();
    setTimeout(
      () => (event.target as unknown as { complete: () => void }).complete(),
      600,
    );
  }

  retryProfile() {
    this.profileResource.reload();
    this.postsList.loadFirst();
  }

  ngOnDestroy() {
    this.postsList.destroy();
    this.likesList.destroy();
    this.savedList.destroy();
  }

  onTabChange(tab: ProfileTab) {
    const openingLikes = tab === 'likes' && this.activeTab() !== 'likes';
    const openingSaved = tab === 'saved' && this.activeTab() !== 'saved';
    this.activeTab.set(tab);
    if (openingLikes) {
      this.likesList.loadFirst();
    }
    if (openingSaved) {
      this.savedList.loadFirst();
    }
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
