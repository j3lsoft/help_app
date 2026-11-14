import { ChangeDetectionStrategy, Component, effect, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ErrorMapConfig } from '@core/errors/error-map.interface';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import {
  IonContent,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonRefresher,
  IonRefresherContent,
  IonText,
  NavController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { PostCardComponent } from '@features/home/components/post-card/post-card.component';
import { PostsApiService } from '@features/posts/services/posts-api.service';
import { createProfilePostsList } from '@features/profile/posts-list/create-profile-posts-list';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';

const PAGE_SIZE = 20;

/** Tag-page failures outside the technical band (0/429/5xx, handled elsewhere). */
const HASHTAG_ERROR_MAP: ErrorMapConfig = {
  fallback: 'Could not load posts for this hashtag. Please try again.',
};

/**
 * Posts carrying one hashtag, newest first. The list is a Posts List source:
 * pagination, the mutation-log projection and the stale-while-revalidate
 * refresh live in the module; this page owns the route's tag, the error
 * presentation and the empty state.
 */
@Component({
  selector: 'app-hashtag-feed',
  templateUrl: './hashtag-feed.page.html',
  styleUrls: ['./hashtag-feed.page.scss'],
  imports: [
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonText,
    BackHeaderComponent,
    PostCardComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HashtagFeedPage implements ViewWillEnter {
  private readonly navCtrl = inject(NavController);
  private readonly route = inject(ActivatedRoute);
  private readonly postsApi = inject(PostsApiService);
  private readonly errorFacade = inject(ErrorFacade);

  readonly tag = this.route.snapshot.paramMap.get('tag') ?? '';

  private readonly list = createProfilePostsList({
    source: 'hashtag-posts',
    fallbackName: 'Unknown author',
    fetchPage: (cursor) =>
      this.postsApi.getPostsByHashtag(this.tag, { limit: PAGE_SIZE, cursor }),
  });

  readonly posts = this.list.posts;
  readonly isLoading = this.list.isLoading;
  readonly loaded = this.list.loaded;
  readonly hasMore = this.list.hasMore;
  private readonly error = this.list.error;

  constructor() {
    // Presentation only: the module surfaces the failure, this page toasts it.
    effect(() => {
      const error = this.error();
      if (error) {
        this.errorFacade.handle(error, HASHTAG_ERROR_MAP);
      }
    });
  }

  ionViewWillEnter(): void {
    this.list.refresh();
  }

  goBack(): void {
    this.navCtrl.back();
  }

  handleRefresh(event: CustomEvent): void {
    this.list.refresh();
    setTimeout(
      () => (event.target as unknown as { complete: () => void }).complete(),
      600
    );
  }

  loadMore(event: CustomEvent): void {
    this.list.loadMore(() =>
      (event.target as unknown as { complete: () => void }).complete()
    );
  }
}
