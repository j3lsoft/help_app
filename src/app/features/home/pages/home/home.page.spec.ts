import { signal, WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { of, throwError } from 'rxjs';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { AppError } from '@core/models/app-error.model';
import { NotificationService } from '@core/services/notification.service';
import { Post } from '@features/posts/models/post-view.model';
import { EngagementStore } from '@features/posts/services/engagement.store';
import { FollowUserDto } from '@features/profile/models/follow.dto';
import { FollowService } from '@features/profile/services/follow.service';
import { RelationshipService } from '@features/profile/services/relationship.service';
import { FeedService } from '../../services/feed.service';
import { HomePage } from './home.page';

const POST: Post = {
  id: 'p1',
  userProfilePic: 'avatar.png',
  userName: 'Alicia',
  username: 'alicia',
  aboutPost: 'hello',
  postImages: [],
  hasLiked: false,
  createdAt: '2026-09-01T00:00:00Z',
};

const SUGGESTION: FollowUserDto = {
  id: 'u2',
  username: 'alice',
  displayName: 'Alice Sierra',
  avatarUrl: 'alice.png',
  isFollow: false,
  followsYou: false,
  bio: null,
};

const FALLBACK_MESSAGE = 'Could not load the feed. Please try again.';
const NOT_FOUND_MESSAGE = 'Feed not found.';

function makeError(status: number, handled = false): AppError {
  return { status, handled };
}

interface Setup {
  posts?: Post[];
  refreshing?: boolean;
  refreshError?: AppError;
}

describe('HomePage', () => {
  let component: HomePage;
  let fixture: ComponentFixture<HomePage>;
  let postsSignal: WritableSignal<Post[]>;
  let refreshingSignal: WritableSignal<boolean>;
  let refreshSpy: jasmine.Spy;
  let errorFacadeSpy: jasmine.SpyObj<ErrorFacade>;
  let routerSpy: jasmine.SpyObj<Router>;

  function configureTestBed(setup: Setup = {}): void {
    postsSignal = signal<Post[]>(setup.posts ?? []);
    refreshingSignal = signal(setup.refreshing ?? false);
    refreshSpy = jasmine.createSpy('refresh').and.returnValue(
      setup.refreshError ? throwError(() => setup.refreshError) : of(undefined)
    );

    const feedService = {
      posts: postsSignal,
      hasMore: signal(false),
      firstPageEndId: signal<string | null>(null),
      refreshing: refreshingSignal,
      refresh: refreshSpy,
      loadMore: jasmine.createSpy('loadMore').and.returnValue(of(undefined)),
    } as unknown as FeedService;

    const followService = {
      suggestions: signal<FollowUserDto[]>([SUGGESTION]),
      refreshSuggestions: jasmine
        .createSpy('refreshSuggestions')
        .and.returnValue(of(undefined)),
    } as unknown as FollowService;

    errorFacadeSpy = jasmine.createSpyObj<ErrorFacade>('ErrorFacade', [
      'handle',
      'getMessage',
    ]);
    errorFacadeSpy.getMessage.and.callFake((error: AppError) =>
      error.status === 404 ? NOT_FOUND_MESSAGE : FALLBACK_MESSAGE
    );
    routerSpy = jasmine.createSpyObj<Router>('Router', [
      'navigate',
      'navigateByUrl',
    ]);

    TestBed.configureTestingModule({
      imports: [HomePage],
      providers: [
        provideIonicAngular(),
        { provide: Router, useValue: routerSpy },
        { provide: FeedService, useValue: feedService },
        { provide: FollowService, useValue: followService },
        {
          provide: RelationshipService,
          useValue: {
            relationship: () => signal({ isFollowing: false, isToggling: false }),
            toggle: jasmine.createSpy('toggle').and.returnValue(of(undefined)),
          },
        },
        { provide: ErrorFacade, useValue: errorFacadeSpy },
        {
          provide: EngagementStore,
          useValue: jasmine.createSpyObj('EngagementStore', [
            'toggleLike',
            'toggleSave',
          ]),
        },
        {
          provide: NotificationService,
          useValue: jasmine.createSpyObj('NotificationService', [
            'showSuccess',
            'showInfo',
          ]),
        },
      ],
    });

    fixture = TestBed.createComponent(HomePage);
    component = fixture.componentInstance;
  }

  function visibleText(): string {
    return (fixture.nativeElement as HTMLElement).textContent ?? '';
  }

  it('exposes an accessible search button that navigates to search', () => {
    configureTestBed();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const searchButton = host.querySelector(
      'button[aria-label="Search"]'
    ) as HTMLButtonElement | null;
    expect(searchButton).not.toBeNull();
    expect(searchButton?.querySelector('ion-icon[aria-hidden="true"]')).not.toBeNull();

    searchButton?.click();
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('search');
  });

  it('keeps the skeleton while the first page is loading', () => {
    configureTestBed({ refreshing: true });
    component.ionViewWillEnter();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.home__feed-skeleton')).not.toBeNull();
    expect(host.querySelectorAll('app-post-card-skeleton').length).toBe(3);
    expect(visibleText()).not.toContain('Nothing here yet');
    expect(component.showFeedError()).toBeFalse();
  });

  it('explains the empty state above the suggestion strip', () => {
    configureTestBed();
    component.ionViewWillEnter();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(visibleText()).toContain('Nothing here yet');
    expect(visibleText()).toContain('Check back later for new posts');
    expect(host.querySelector('app-suggestion-list')).not.toBeNull();
    expect(host.querySelector('.home__feed-skeleton')).toBeNull();
  });

  it('shows an actionable inline error with Retry when the first page fails', () => {
    const error = makeError(400);
    configureTestBed({ refreshError: error });
    component.ionViewWillEnter();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(visibleText()).toContain('Could not load the feed');
    expect(errorFacadeSpy.getMessage).toHaveBeenCalledWith(error, jasmine.anything());
    expect(error.handled).toBeTrue();

    const retry = host.querySelector(
      'button[aria-label="Retry loading posts"]'
    ) as HTMLButtonElement | null;
    expect(retry).not.toBeNull();
    expect(retry?.textContent).toContain('Retry');
    expect(refreshSpy).toHaveBeenCalledTimes(1);

    refreshSpy.and.returnValue(of(undefined));
    retry?.click();
    fixture.detectChanges();

    expect(refreshSpy).toHaveBeenCalledTimes(2);
    expect(component.feedError()).toBeNull();
    expect(host.querySelector('button[aria-label="Retry loading posts"]')).toBeNull();
    expect(visibleText()).not.toContain(FALLBACK_MESSAGE);
  });

  it('shows not found without Retry for a 404', () => {
    const error = makeError(404);
    configureTestBed({ refreshError: error });
    component.ionViewWillEnter();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(visibleText()).toContain('Feed not found');
    expect(visibleText()).toContain(NOT_FOUND_MESSAGE);
    expect(host.querySelector('button[aria-label="Retry loading posts"]')).toBeNull();
  });

  it('does not add an inline state for an already handled technical error', () => {
    const error = makeError(500, true);
    configureTestBed({ refreshError: error });
    component.ionViewWillEnter();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(component.feedError()).toBeNull();
    expect(visibleText()).not.toContain(FALLBACK_MESSAGE);
    expect(host.querySelector('button[aria-label="Retry loading posts"]')).toBeNull();
    expect(errorFacadeSpy.handle).toHaveBeenCalledWith(error, jasmine.anything());
  });

  it('keeps existing posts and the toast behaviour when a refresh fails', () => {
    configureTestBed({ posts: [POST], refreshError: makeError(400) });
    component.ionViewWillEnter();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-post-card')).not.toBeNull();
    expect(component.feedError()).toBeNull();
    expect(host.querySelector('button[aria-label="Retry loading posts"]')).toBeNull();
    expect(errorFacadeSpy.handle).toHaveBeenCalledWith(
      jasmine.objectContaining({ status: 400 }),
      jasmine.anything()
    );
  });
});
