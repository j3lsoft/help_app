import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { ErrorMapConfig } from '@core/errors/error-map.interface';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { AppError } from '@core/models/app-error.model';
import { FollowService } from '@features/profile/services/follow.service';
import { RelationshipService } from '@features/profile/services/relationship.service';
import {
  catchSocialError,
  followActionContext,
} from '@features/profile/utils/social-page-error.utils';
import {
  IonContent,
  IonIcon,
  IonImg,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRefresher,
  IonRefresherContent,
  IonText,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { TopBarComponent } from '@shared/components/top-bar/top-bar.component';
import { addIcons } from 'ionicons';
import { refreshOutline, search } from 'ionicons/icons';
import { catchError, EMPTY, finalize, tap } from 'rxjs';
import { PostCardComponent } from '../../components/post-card/post-card.component';
import { PostCardSkeletonComponent } from '../../components/post-card-skeleton/post-card-skeleton.component';
import {
  StoryListComponent,
  UserStory,
} from '../../components/story-list/story-list.component';
import { SuggestionListComponent } from '../../components/suggestion-list/suggestion-list.component';
import { MOCK_USERS_STORIES } from '../../data/home.mock';
import { FeedService } from '../../services/feed.service';

/** Feed failures outside the technical band (0/429/5xx, handled elsewhere). */
const FEED_ERROR_MAP: ErrorMapConfig = {
  byStatus: {
    401: 'Your session has expired. Please sign in again.',
    404: 'Feed not found.',
  },
  fallback: 'Could not load the feed. Please try again.',
};

function catchFeedError(
  errorFacade: ErrorFacade,
  onError: (error: AppError) => void
) {
  return catchError((error: AppError) => {
    // Inline states mark the error as handled before the facade runs, so the
    // facade does not also show a toast. Already-handled technical errors
    // keep their interceptor toast and skip the inline state.
    onError(error);
    errorFacade.handle(error, FEED_ERROR_MAP);
    return EMPTY;
  });
}

@Component({
  selector: 'app-home',
  templateUrl: './home.page.html',
  styleUrls: ['./home.page.scss'],
  imports: [
    IonContent,
    IonIcon,
    IonImg,
    IonRefresher,
    IonRefresherContent,
    IonText,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    TopBarComponent,
    StoryListComponent,
    PostCardComponent,
    PostCardSkeletonComponent,
    SuggestionListComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePage implements ViewWillEnter {
  private router = inject(Router);
  private readonly followService = inject(FollowService);
  private readonly relationships = inject(RelationshipService);
  private readonly errorFacade = inject(ErrorFacade);
  private readonly feed = inject(FeedService);

  readonly usersStories = signal<UserStory[]>(MOCK_USERS_STORIES);
  readonly postsList = this.feed.posts;
  readonly hasMorePosts = this.feed.hasMore;
  readonly firstPageEndId = this.feed.firstPageEndId;
  readonly feedRefreshing = this.feed.refreshing;

  readonly suggestionsList = this.followService.suggestions;

  /** Only a failed first page with no posts replaces the list with an inline state. */
  readonly feedError = signal<AppError | null>(null);
  readonly showFeedError = computed(
    () => this.feedError() !== null && this.postsList().length === 0
  );
  readonly feedIsNotFound = computed(() => this.feedError()?.status === 404);
  readonly feedErrorMessage = computed(() => {
    const error = this.feedError();
    return error ? this.errorFacade.getMessage(error, FEED_ERROR_MAP) : '';
  });

  constructor() {
    addIcons({ search, refreshOutline });
  }

  ionViewWillEnter(): void {
    this.followService
      .refreshSuggestions()
      .pipe(catchSocialError(this.errorFacade, 'suggestions'))
      .subscribe();

    this.loadFeed().subscribe();
  }

  /** Retry for the inline first-page error. */
  retryFeed(): void {
    this.loadFeed().subscribe();
  }

  private loadFeed() {
    this.feedError.set(null);
    return this.feed.refresh().pipe(
      tap(() => this.feedError.set(null)),
      catchFeedError(this.errorFacade, (error) => this.handleFeedError(error))
    );
  }

  /** An inline state is only for a first-page failure with no posts to keep. */
  private handleFeedError(error: AppError): void {
    if (error.handled || this.postsList().length > 0) {
      return;
    }
    this.feedError.set(error);
    error.handled = true;
  }

  loadMorePosts(event: CustomEvent): void {
    const complete = () =>
      (event.target as unknown as { complete: () => void }).complete();

    if (!this.feed.hasMore()) {
      complete();
      return;
    }

    this.feed
      .loadMore()
      .pipe(
        tap(() => this.feedError.set(null)),
        catchFeedError(this.errorFacade, (error) => this.handleFeedError(error)),
        finalize(complete)
      )
      .subscribe();
  }

  handleRefresh(event: CustomEvent): void {
    this.loadFeed()
      .pipe(
        finalize(() =>
          (event.target as unknown as { complete: () => void }).complete()
        )
      )
      .subscribe();
  }

  goTo(screen: string) {
    this.router.navigateByUrl(screen);
  }

  goToUserProfile(username: string) {
    this.router.navigateByUrl(`user-profile/${username}`);
  }

  handleFollowToggle(userId: string) {
    const isFollowing = this.relationships.relationship(userId)().isFollowing;
    this.relationships
      .toggle(userId)
      .pipe(
        catchSocialError(
          this.errorFacade,
          followActionContext(isFollowing),
        ),
      )
      .subscribe();
  }
}
