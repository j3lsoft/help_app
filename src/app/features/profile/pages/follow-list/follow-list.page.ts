import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonContent,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonSpinner,
  IonText,
  ViewWillEnter,
  NavController,
} from '@ionic/angular/standalone';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';
import { FollowerListComponent } from '../../components/follower-list/follower-list.component';
import { FollowUserDto } from '../../models/follow.dto';
import { ErrorFacade } from 'src/app/core/errors/facades/error.facade';
import {
  SOCIAL_ERROR_MAP,
  SocialErrorContext,
} from '../../errors/social-error.config';
import { FollowService } from '../../services/follow.service';
import { RelationshipService } from '../../services/relationship.service';
import {
  catchSocialError,
  followActionContext,
} from '../../utils/social-page-error.utils';
import { addIcons } from 'ionicons';
import { peopleOutline } from 'ionicons/icons';
import { finalize, map } from 'rxjs';

type FollowListMode = 'followers' | 'followings' | 'suggestions';

@Component({
  selector: 'app-follow-list',
  templateUrl: './follow-list.page.html',
  styleUrls: ['./follow-list.page.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    BackHeaderComponent,
    FollowerListComponent,
    IonContent,
    IonIcon,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    IonSpinner,
    IonText,
  ],
})
export class FollowListPage implements ViewWillEnter {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly navCtrl = inject(NavController);
  private readonly followService = inject(FollowService);
  private readonly relationships = inject(RelationshipService);
  private readonly errorFacade = inject(ErrorFacade);

  private readonly userId = toSignal(
    this.route.paramMap.pipe(map((p) => p.get('userId')))
  );

  readonly mode = toSignal(
    this.route.data.pipe(
      map((data) => (data['mode'] as FollowListMode) ?? 'followers')
    ),
    { initialValue: 'followers' as FollowListMode }
  );

  readonly pageTitle = computed(() => {
    switch (this.mode()) {
      case 'followers':
        return 'Followers';
      case 'followings':
        return 'Following';
      case 'suggestions':
        return 'Suggestions for you';
    }
  });

  readonly emptyMessage = computed(() => {
    switch (this.mode()) {
      case 'followers':
        return 'No followers yet';
      case 'followings':
        return 'No followings yet';
      case 'suggestions':
        return 'No suggestions right now';
    }
  });

  readonly items = computed(() => {
    switch (this.mode()) {
      case 'followers':
        return this.followService.followers();
      case 'followings':
        return this.followService.followings();
      case 'suggestions':
        return this.followService.suggestions();
    }
  });

  readonly loading = computed(() => {
    switch (this.mode()) {
      case 'followers':
        return this.followService.followersLoading();
      case 'followings':
        return this.followService.followingsLoading();
      case 'suggestions':
        return this.followService.suggestionsLoading();
    }
  });

  readonly hasMore = computed(() => {
    switch (this.mode()) {
      case 'followers':
        return this.followService.hasMoreFollowers();
      case 'followings':
        return this.followService.hasMoreFollowings();
      case 'suggestions':
        return this.followService.hasMoreSuggestions();
    }
  });

  readonly errorContext = computed((): SocialErrorContext => {
    switch (this.mode()) {
      case 'followers':
        return 'followers';
      case 'followings':
        return 'followings';
      case 'suggestions':
        return 'suggestions';
    }
  });

  readonly errorMessage = computed(() => {
    const mode = this.mode();
    const error =
      mode === 'followers'
        ? this.followService.followersError()
        : mode === 'followings'
          ? this.followService.followingsError()
          : this.followService.suggestionsError();
    return error
      ? this.errorFacade.getMessage(error, SOCIAL_ERROR_MAP[this.errorContext()])
      : null;
  });

  constructor() {
    addIcons({ peopleOutline });
  }

  ionViewWillEnter() {
    this.loadList(this.userId() ?? null, true);
  }

  goBack() {
    this.navCtrl.back();
  }

  onToggleFollow(user: FollowUserDto) {
    const isFollowing = this.relationships.relationship(user.id)().isFollowing;
    this.relationships
      .toggle(user.id)
      .pipe(
        catchSocialError(
          this.errorFacade,
          followActionContext(isFollowing)
        )
      )
      .subscribe();
  }

  onUserClick(username: string) {
    this.router.navigateByUrl(`user-profile/${username}`);
  }

  onLoadMore(event: CustomEvent) {
    this.loadList(this.userId() ?? null, false, () => {
      (event.target as HTMLIonInfiniteScrollElement).complete();
    });
  }

  private loadList(
    userId: string | null,
    reset: boolean,
    onComplete?: () => void
  ): void {
    let load$: ReturnType<FollowService['loadFollowers']>;

    switch (this.mode()) {
      case 'followers':
        if (!userId) return;
        load$ = this.followService.loadFollowers(userId, reset);
        break;
      case 'followings':
        if (!userId) return;
        load$ = this.followService.loadFollowings(userId, reset);
        break;
      case 'suggestions':
        load$ = this.followService.loadSuggestions(reset);
        break;
    }

    load$
      .pipe(
        catchSocialError(this.errorFacade, this.errorContext()),
        finalize(() => onComplete?.())
      )
      .subscribe();
  }
}
