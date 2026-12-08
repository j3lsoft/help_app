import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import {
  ActivatedRoute,
  ParamMap,
  Router,
  convertToParamMap,
} from '@angular/router';
import { AlertController, NavController } from '@ionic/angular/standalone';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { AppError } from '@core/models/app-error.model';
import { LoggerService } from '@core/services/logger.service';
import { NotificationService } from '@core/services/notification.service';
import { AuthService } from '@features/auth/services/auth.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { EngagementStore } from '@features/posts/services/engagement.store';
import { LikesApiService } from '../..//services/likes-api.service';
import { SavesApiService } from '../../services/saves-api.service';
import { CommentsApiService } from '../../services/comments-api.service';
import { FeedApiService } from '@features/home/services/feed-api.service';
import { FeedService } from '@features/home/services/feed.service';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { POST_ERROR_MAP } from '../../errors/post-error.config';
import { PostResponseDto } from '../../models/post.dto';
import { PostsApiService } from '../../services/posts-api.service';
import { PostDetailPage, parseImageIndex } from './post-detail.page';
import { PostCommentsComponent } from '../../components/post-comments/post-comments.component';

const POST_DTO: PostResponseDto = {
  id: 'post-1',
  authorId: 'user-1',
  content: 'hello carousel',
  media: [
    {
      id: 'ref-2',
      mediaFileId: 'media-2',
      position: 1,
      publicUrl: 'https://storage.example.com/b.jpg',
      mimeType: 'image/jpeg',
    },
    {
      id: 'ref-1',
      mediaFileId: 'media-1',
      position: 0,
      publicUrl: 'https://storage.example.com/a.jpg',
      mimeType: 'image/jpeg',
    },
  ],
  author: { id: 'author-1', username: 'author', displayName: 'Author', avatarUrl: null },
  hashtags: [],
  mentions: [],
  status: 'published',
  createdAt: '2026-08-25T00:00:00Z',
  updatedAt: '2026-08-25T00:00:00Z',
  likeCount: 7,
  commentCount: 3,
  hasLiked: false,
  hasSaved: false,
};

describe('PostDetailPage', () => {
  let component: PostDetailPage;
  let fixture: ComponentFixture<PostDetailPage>;
  let routerSpy: jasmine.SpyObj<Router>;
  let navControllerSpy: jasmine.SpyObj<NavController>;
  let alertControllerSpy: jasmine.SpyObj<AlertController>;
  let notificationSpy: jasmine.SpyObj<NotificationService>;
  let postsApiSpy: jasmine.SpyObj<PostsApiService>;
  let likesApiSpy: jasmine.SpyObj<LikesApiService>;
  let pendingLike$: Subject<{ likeCount: number; hasLiked: boolean }>;
  let errorFacadeSpy: jasmine.SpyObj<ErrorFacade>;
  let feedService: FeedService;
  let routeParamMap$: BehaviorSubject<ParamMap>;

  async function settle(): Promise<void> {
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
  }

  beforeEach(waitForAsync(() => {
    routeParamMap$ = new BehaviorSubject(convertToParamMap({ id: 'post-1' }));
    routerSpy = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']);
    navControllerSpy = jasmine.createSpyObj('NavController', ['back']);
    alertControllerSpy = jasmine.createSpyObj('AlertController', ['create']);
    notificationSpy = jasmine.createSpyObj('NotificationService', [
      'showSuccess',
      'showInfo',
    ]);
    postsApiSpy = jasmine.createSpyObj('PostsApiService', [
      'getPostById',
      'editPost',
      'deletePost',
      'getHashtagSuggestions',
    ]);
    postsApiSpy.getHashtagSuggestions.and.returnValue(of({ items: [] }));
    pendingLike$ = new Subject();
    likesApiSpy = jasmine.createSpyObj('LikesApiService', [
      'like',
      'unlike',
      'getLikedPosts',
    ]);
    likesApiSpy.like.and.returnValue(pendingLike$);
    likesApiSpy.unlike.and.returnValue(of(void 0));

    const commentsApiSpy = jasmine.createSpyObj<CommentsApiService>(
      'CommentsApiService',
      ['create', 'reply', 'getRoots', 'getReplies', 'remove']
    );
    commentsApiSpy.getRoots.and.returnValue(of({ items: [], nextCursor: null }));
    commentsApiSpy.getReplies.and.returnValue(
      of({ items: [], nextCursor: null })
    );

    const savesApiSpy = jasmine.createSpyObj('SavesApiService', [
      'save',
      'unsave',
      'getSavedPosts',
    ]);
    savesApiSpy.save.and.returnValue(of({ hasSaved: true }));
    savesApiSpy.unsave.and.returnValue(of(void 0));
    errorFacadeSpy = jasmine.createSpyObj('ErrorFacade', [
      'handle',
      'getMessage',
    ]);
    postsApiSpy.getPostById.and.callFake((id: string) => {
      if (id === 'post-no-image') {
        return of({ ...POST_DTO, id, media: [] });
      }
      if (id === 'post-with-image') {
        return of({ ...POST_DTO, id });
      }
      return of(POST_DTO);
    });
    errorFacadeSpy.getMessage.and.returnValue('Failed to load post.');

    const authSpy = jasmine.createSpyObj<AuthService>('AuthService', [], [
      'currentUser',
    ]);
    Object.defineProperty(authSpy, 'currentUser', {
      value: () => ({
        id: 'user-1',
        email: 'a@b.com',
        emailVerified: true,
        username: 'tester',
        displayName: 'Tester',
        avatarUrl: null,
      }),
    });

    TestBed.configureTestingModule({
      imports: [PostDetailPage],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: routeParamMap$,
            snapshot: { paramMap: convertToParamMap({ id: 'post-1' }) },
          },
        },
        { provide: Router, useValue: routerSpy },
        {
          provide: NavController,
          useValue: navControllerSpy,
        },
        {
          provide: AlertController,
          useValue: alertControllerSpy,
        },
        { provide: NotificationService, useValue: notificationSpy },
        { provide: PostsApiService, useValue: postsApiSpy },
        { provide: LikesApiService, useValue: likesApiSpy },
        { provide: SavesApiService, useValue: savesApiSpy },
        { provide: CommentsApiService, useValue: commentsApiSpy },
        {
          provide: ProfileApiService,
          useValue: jasmine.createSpyObj('ProfileApiService', {
            suggestUsernames: of({ items: [] }),
          }),
        },
        {
          provide: FeedApiService,
          useValue: jasmine.createSpyObj('FeedApiService', ['getFeed']),
        },
        { provide: AuthService, useValue: authSpy },
        {
          provide: ProfileApiService,
          useValue: jasmine.createSpyObj('ProfileApiService', {
            suggestUsernames: of({ items: [] }),
          }),
        },
        { provide: ErrorFacade, useValue: errorFacadeSpy },
        {
          provide: LoggerService,
          useValue: jasmine.createSpyObj('LoggerService', [
            'error',
            'debug',
            'info',
            'warn',
          ]),
        },
      ],
    }).compileComponents();
  }));

  beforeEach(async () => {
    fixture = TestBed.createComponent(PostDetailPage);
    component = fixture.componentInstance;
    feedService = TestBed.inject(FeedService);
    fixture.detectChanges();
    await settle();
  });

  afterEach(() => {
    document.documentElement.style.removeProperty('--keyboard-inset-bottom');
  });

  /** How far the sticky composer actually moves when the keyboard inset is published. */
  async function liftFromKeyboardInset(postId: string): Promise<number> {
    routeParamMap$.next(convertToParamMap({ id: postId }));
    await settle();
    const host = fixture.nativeElement as HTMLElement;
    host.style.cssText = 'display: block; width: 750px; height: 700px;';
    const content = host.querySelector('ion-content') as HTMLIonContentElement | null;
    if (content) {
      content.style.height = '600px';
      await settle();
      const scroller = content.shadowRoot?.querySelector(
        '.inner-scroll'
      ) as HTMLElement | null;
      if (scroller) {
        scroller.scrollTop = scroller.scrollHeight;
        await settle();
      }
    }
    const composer = (fixture.nativeElement as HTMLElement).querySelector(
      'app-post-comments .comments__composer'
    ) as HTMLElement;
    const before = composer.getBoundingClientRect().bottom;

    let after = 0;
    try {
      document.documentElement.style.setProperty('--keyboard-inset-bottom', '320px');
      await settle();
      after = composer.getBoundingClientRect().bottom;
    } finally {
      document.documentElement.style.removeProperty('--keyboard-inset-bottom');
    }
    return before - after;
  }

  describe('post author profile', () => {
    async function mount(dto: PostResponseDto): Promise<HTMLElement> {
      postsApiSpy.getPostById.and.returnValue(of(dto));
      const next = TestBed.createComponent(PostDetailPage);
      next.detectChanges();
      await next.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      next.detectChanges();
      return next.nativeElement as HTMLElement;
    }

    it('opens the author PublicProfile by Username', async () => {
      const host = await mount({ ...POST_DTO, authorId: 'user-2' });
      const link = host.querySelector('.detail__author--link') as HTMLElement;
      expect(link).not.toBeNull();
      expect(link.getAttribute('aria-label')).toBe('View profile of Author');
      link.click();
      expect(routerSpy.navigate).toHaveBeenCalledWith([
        '/user-profile',
        'author',
      ]);
    });

    it('opens the Viewer own profile for the Viewer post', async () => {
      const host = await mount(POST_DTO);
      const link = host.querySelector('.detail__author--link') as HTMLElement;
      expect(link).not.toBeNull();
      expect(link.getAttribute('aria-label')).toBe('Your profile');
      link.click();
      expect(routerSpy.navigate).toHaveBeenCalledWith(['/tabs/profile']);
    });

    it('keeps an empty author block non-interactive', async () => {
      const host = await mount({
        ...POST_DTO,
        authorId: 'user-2',
        author: { id: '', username: '', displayName: '', avatarUrl: null },
      });
      expect(host.querySelector('.detail__author--link')).toBeNull();
      expect(host.querySelector('.detail__author')?.textContent).toContain(
        'Unknown author'
      );
    });
  });

  describe('comments composer with the keyboard', () => {
    it('lifts the composer by the keyboard inset with and without images', async () => {
      expect(await liftFromKeyboardInset('post-no-image')).toBeGreaterThan(250);
      expect(await liftFromKeyboardInset('post-with-image')).toBeGreaterThan(250);
    });

    it('keeps the composer above the carousel dots when the keyboard lifts it', async () => {
      routeParamMap$.next(convertToParamMap({ id: 'post-with-image' }));
      await settle();
      const host = fixture.nativeElement as HTMLElement;
      host.style.cssText = 'display: block; width: 750px; height: 700px;';
      const content = host.querySelector('ion-content') as HTMLIonContentElement;
      content.style.height = '600px';
      document.documentElement.style.setProperty('--keyboard-inset-bottom', '320px');
      await settle();

      const dots = host.querySelector('.carousel__dots') as HTMLElement;
      const composer = host.querySelector(
        'app-post-comments .comments__composer'
      ) as HTMLElement;
      expect(dots).not.toBeNull();
      // The lifted composer must paint above the carousel's floating controls.
      expect(Number(getComputedStyle(composer).zIndex)).toBeGreaterThan(
        Number(getComputedStyle(dots).zIndex)
      );
    });

    /** Mounts a fresh detail view with a long comment thread and a real scrollport. */
    async function mountLongThread(): Promise<{
      content: HTMLIonContentElement;
      scroller: HTMLElement;
      composer: HTMLElement;
    }> {
      routeParamMap$.next(convertToParamMap({ id: 'post-long' }));
      const commentsApi = TestBed.inject(CommentsApiService) as jasmine.SpyObj<CommentsApiService>;
      commentsApi.getRoots.and.returnValue(
        of({
          items: Array.from({ length: 14 }, (_, i) => ({
            id: 'c-many-' + i,
            parentId: null,
            content: 'Comment number ' + i,
            mentions: [],
            author: { id: 'author-1', username: 'author', displayName: 'Author', avatarUrl: null },
            createdAt: '2026-11-15T10:00:00Z',
            removedAt: null,
            replyCount: 0,
          })),
          nextCursor: null,
        })
      );
      const next = TestBed.createComponent(PostDetailPage);
      const host = next.nativeElement as HTMLElement;
      host.style.cssText = 'display: block; width: 750px; height: 700px;';
      next.detectChanges();
      await next.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      next.detectChanges();
      const content = host.querySelector('ion-content') as HTMLIonContentElement;
      content.style.height = '600px';
      await next.whenStable();
      const scroller = (content as any).scrollEl as HTMLElement;
      scroller.scrollTop = scroller.scrollHeight;
      await new Promise((resolve) => setTimeout(resolve));
      next.detectChanges();
      const composer = host.querySelector(
        'app-post-comments .comments__composer'
      ) as HTMLElement;
      return { content, scroller, composer };
    }

    it('adds scroll room for the comments while the keyboard is open', async () => {
      const { scroller } = await mountLongThread();
      const resting = scroller.scrollHeight - scroller.clientHeight;
      document.documentElement.style.setProperty('--keyboard-inset-bottom', '320px');
      await new Promise((resolve) => setTimeout(resolve));
      const keyboard = scroller.scrollHeight - scroller.clientHeight;
      expect(keyboard - resting).toBeGreaterThan(250);
    });

    it('keeps the composer pinned above the keyboard at the top of the post', async () => {
      const { content, scroller, composer } = await mountLongThread();
      document.documentElement.style.setProperty('--keyboard-inset-bottom', '320px');
      await new Promise((resolve) => setTimeout(resolve));
      scroller.scrollTop = 0;
      await new Promise((resolve) => setTimeout(resolve));
      const gap = window.innerHeight - composer.getBoundingClientRect().bottom;
      expect(gap).toBeGreaterThan(250);
      expect(gap).toBeLessThan(400);
    });

    it('lifts the composer only once when scrolled to the end with the keyboard open', async () => {
      const { content, scroller, composer } = await mountLongThread();
      document.documentElement.style.setProperty('--keyboard-inset-bottom', '320px');
      await new Promise((resolve) => setTimeout(resolve));
      scroller.scrollTop = scroller.scrollHeight;
      await new Promise((resolve) => setTimeout(resolve));
      const gap = window.innerHeight - composer.getBoundingClientRect().bottom;
      // One keyboard height: the composer rests just above the keyboard, not
      // doubled to two heights after the extra scroll room is consumed.
      expect(gap).toBeGreaterThan(250);
      expect(gap).toBeLessThan(400);
    });

    it('sits flush with the bottom edge when the keyboard is closed', async () => {
      const { composer } = await mountLongThread();
      expect(parseFloat(getComputedStyle(composer).bottom)).toBe(0);
    });

  });

  it('should create and fetch the post by id', () => {
    expect(component).toBeTruthy();
    expect(postsApiSpy.getPostById).toHaveBeenCalledWith('post-1');
    expect(component.post()).toEqual(POST_DTO);
  });

  it('should scroll to the comments section when opened with the ?comments deep link', async () => {
    const scrollSpy = spyOn(Element.prototype, 'scrollIntoView');
    const routeStub = TestBed.inject(ActivatedRoute) as unknown as {
      snapshot: { queryParamMap?: ParamMap };
    };
    routeStub.snapshot.queryParamMap = convertToParamMap({ comments: '1' });

    const linkFixture = TestBed.createComponent(PostDetailPage);
    const linkComponent = linkFixture.componentInstance;
    linkFixture.detectChanges();
    await linkFixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    linkFixture.detectChanges();

    expect(
      (linkComponent as unknown as { commentsTarget: () => boolean })
        .commentsTarget()
    ).toBe(true);
    expect(scrollSpy).toHaveBeenCalled();
  });

  it('should not scroll to the comments on a plain detail visit', async () => {
    const revealSpy = spyOn(PostCommentsComponent.prototype, 'reveal');
    const routeStub = TestBed.inject(ActivatedRoute) as unknown as {
      snapshot: { queryParamMap?: ParamMap };
    };
    routeStub.snapshot.queryParamMap = convertToParamMap({});

    const linkFixture = TestBed.createComponent(PostDetailPage);
    linkFixture.detectChanges();
    await linkFixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    linkFixture.detectChanges();

    expect(revealSpy).not.toHaveBeenCalled();
  });

  it('should render author, content and carousel images in position order', () => {
    expect(component.images()).toEqual([
      'https://storage.example.com/a.jpg',
      'https://storage.example.com/b.jpg',
    ]);

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Author');
    expect(host.textContent).toContain('hello carousel');
    expect(host.querySelectorAll('.carousel__image').length).toBe(2);
  });

  it('should render the post content as body text', () => {
    const host = fixture.nativeElement as HTMLElement;
    const body = host.querySelector('.detail__body');
    expect(body).not.toBeNull();
    expect(body?.textContent).toContain('hello carousel');
  });

  it('applies the like pessimistically through the shared store and settles with the response', () => {
    expect(component.liked()).toBeFalse();
    expect(component.likeCount()).toBe(7);

    component.toggleLike();

    expect(component.liked()).toBeTrue();
    expect(component.likeCount()).toBe(8);
    expect(likesApiSpy.like).toHaveBeenCalledWith('post-1');
    expect(likesApiSpy.unlike).not.toHaveBeenCalled();

    pendingLike$.next({ likeCount: 9, hasLiked: true });
    expect(component.likeCount()).toBe(9);

    component.toggleLike();
    fixture.detectChanges();

    expect(component.liked()).toBeFalse();
    expect(component.likeCount()).toBe(8);
    expect(likesApiSpy.unlike).toHaveBeenCalledWith('post-1');
  });

  it('should open the fullscreen viewer on the tapped image and close it', () => {
    component.openViewer(1);
    expect(component.viewerOpen()).toBeTrue();
    expect(component.viewerIndex()).toBe(1);

    component.closeViewer();
    expect(component.viewerOpen()).toBeFalse();
  });

  it('should render the post date in long format as static text', () => {
    const host = fixture.nativeElement as HTMLElement;
    const date = host.querySelector('.detail__date');
    expect(date).not.toBeNull();
    expect(date?.tagName).toBe('SPAN');
    expect(host.querySelector('button.detail__date')).toBeNull();
  });

  it('should toggle save through the shared store with a write-through request', () => {
    const savesApiSpy = TestBed.inject(SavesApiService) as jasmine.SpyObj<SavesApiService>;
    expect(component.saved()).toBeFalse();

    component.toggleSave();
    expect(savesApiSpy.save).toHaveBeenCalledWith('post-1');
    expect(component.saved()).toBeTrue();
    expect(
      TestBed.inject(FeedService)
        .overrides()
        .engagement.get('post-1')?.postSaved,
    ).toBeTrue();

    component.toggleSave();
    expect(savesApiSpy.unsave).toHaveBeenCalledWith('post-1');
    expect(component.saved()).toBeFalse();
  });

  it('should show the inline comment count next to the comments action', () => {
    expect(component.commentsCount()).toBe(3);
  });

  it('should render the four post actions', () => {
    const host = fixture.nativeElement as HTMLElement;
    const actions = host.querySelectorAll('.detail__action');
    expect(actions.length).toBe(4);
    expect(host.querySelector('.detail__action-icon-wrap--liked')).toBeNull();
    expect(host.querySelector('.detail__action-icon-wrap--saved')).toBeNull();
  });

  it('should highlight the like action when liked', () => {
    const host = fixture.nativeElement as HTMLElement;

    component.toggleLike();
    fixture.detectChanges();

    expect(host.querySelector('.detail__action-icon-wrap--liked')).not.toBeNull();
    expect(host.querySelector('.detail__action-count--liked')).not.toBeNull();
  });

  it('should highlight the save action when saved', () => {
    const host = fixture.nativeElement as HTMLElement;

    component.toggleSave();
    fixture.detectChanges();

    expect(host.querySelector('.detail__action-icon-wrap--saved')).not.toBeNull();
  });

  it('should not render a saved state word in the save action slot', () => {
    const host = fixture.nativeElement as HTMLElement;

    component.toggleSave();
    fixture.detectChanges();

    const save = host.querySelector(
      '[aria-label="Remove from saved"]'
    ) as HTMLButtonElement;
    expect(save).not.toBeNull();
    expect(save.getAttribute('aria-pressed')).toBe('true');
    // The slot is icon-only: no "Saved" word and no count span.
    expect(save.textContent?.trim()).toBe('');
    expect(host.querySelector('.detail__action-count--saved')).toBeNull();
  });

  it('should scroll to the inline comments instead of navigating away', () => {
    component.goToComments();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
  });

  it('should label the comments action as writing and focus the composer', () => {
    const focusSpy = spyOn(
      PostCommentsComponent.prototype,
      'focusInput'
    );
    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector(
      '[aria-label="Write a comment"]'
    ) as HTMLButtonElement;

    expect(button).not.toBeNull();
    expect(host.querySelector('[aria-label="View comments"]')).toBeNull();

    button.click();

    expect(focusSpy).toHaveBeenCalled();
  });

  it('should show not-found for missing posts', async () => {
    const notFound: AppError = { status: 404, handled: false };
    postsApiSpy.getPostById.and.returnValue(throwError(() => notFound));

    fixture = TestBed.createComponent(PostDetailPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle();

    expect(component.isNotFound()).toBeTrue();
    expect(component.errorMessage()).toBe(
      'It may have been deleted, or the link is wrong.'
    );
    expect(errorFacadeSpy.handle).not.toHaveBeenCalled();
  });

  it('should show retryable error when loading fails', async () => {
    const serverError: AppError = { status: 500, handled: false };
    postsApiSpy.getPostById.and.returnValue(throwError(() => serverError));

    fixture = TestBed.createComponent(PostDetailPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle();

    expect(component.isNotFound()).toBeFalse();
    expect(errorFacadeSpy.handle).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Retry'
    );
  });

  it('exposes the owner menu from its trigger with aria wiring', () => {
    expect(component.isOwner()).toBeTrue();
    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector(
      '#post-options-trigger'
    ) as HTMLButtonElement;

    expect(trigger).not.toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-controls')).toBeNull();

    trigger.click();
    fixture.detectChanges();

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe('post-options-menu');
    expect(host.querySelector('#post-options-menu')).not.toBeNull();
    expect(host.textContent).toContain('Edit');
    expect(host.textContent).toContain('Delete');
  });

  it('moves focus into the menu and returns it to the trigger on Escape', async () => {
    const host = fixture.nativeElement as HTMLElement;
    document.body.appendChild(host);
    try {
      const trigger = host.querySelector(
        '#post-options-trigger'
      ) as HTMLButtonElement;
      trigger.focus();
      trigger.click();
      fixture.detectChanges();
      await settle();

      const menu = host.querySelector('#post-options-menu') as HTMLElement;
      const items = Array.from(
        menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
      );
      expect(document.activeElement).toBe(items[0]);

      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
      );
      expect(document.activeElement).toBe(items[1]);

      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })
      );
      expect(document.activeElement).toBe(items[0]);

      menu.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
      fixture.detectChanges();

      expect(component.menuOpen()).toBeFalse();
      expect(document.activeElement).toBe(trigger);
    } finally {
      host.remove();
    }
  });

  it('closes the owner menu from the backdrop and restores focus', async () => {
    const host = fixture.nativeElement as HTMLElement;
    document.body.appendChild(host);
    try {
      const trigger = host.querySelector(
        '#post-options-trigger'
      ) as HTMLButtonElement;
      trigger.focus();
      trigger.click();
      fixture.detectChanges();
      await settle();

      (host.querySelector('.detail__menu-backdrop') as HTMLElement).click();
      fixture.detectChanges();

      expect(component.menuOpen()).toBeFalse();
      expect(document.activeElement).toBe(trigger);
    } finally {
      host.remove();
    }
  });

  it('gives the page a visually hidden h1 and no visible header title', () => {
    const host = fixture.nativeElement as HTMLElement;
    const heading = host.querySelector('h1');
    expect(heading).not.toBeNull();
    expect(heading?.classList).toContain('detail__sr-only');
    expect(heading?.textContent).toContain('Author');
    expect(host.querySelector('.back-header__title')).toBeNull();
  });

  it('should start and cancel editing without calling the API', async () => {
    component.startEdit();

    expect(component.editing()).toBeTrue();
    expect(component.draft.value).toBe('hello carousel');
    expect(component.canSaveEdit()).toBeFalse();

    await component.cancelEdit();

    expect(alertControllerSpy.create).not.toHaveBeenCalled();
    expect(component.editing()).toBeFalse();
    expect(postsApiSpy.editPost).not.toHaveBeenCalled();
  });

  it('enables saving only once the draft changes', () => {
    component.startEdit();

    component.draft.setValue('hello carousel!');

    expect(component.canSaveEdit()).toBeTrue();
  });

  it('should save edits and reflect them in the feed', async () => {
    const updated = { ...POST_DTO, content: 'edited content' };
    postsApiSpy.editPost.and.returnValue(of(updated));
    postsApiSpy.getPostById.and.returnValue(of(updated));
    feedService.prependPost({
      id: 'post-1',
      userProfilePic: '',
      userName: 'Tester',
      username: '',
      aboutPost: 'hello carousel',
      commentCount: 0,
      postImages: [],
      hasLiked: false,
    });

    component.startEdit();
    component.draft.setValue('edited content');
    await component.saveEdit();
    await settle();

    expect(postsApiSpy.editPost).toHaveBeenCalledWith('post-1', {
      content: 'edited content',
      mediaIds: ['media-1', 'media-2'],
    });
    expect(
      feedService.posts().find((p) => p.id === 'post-1')?.aboutPost
    ).toBe('edited content');
    expect(component.editing()).toBeFalse();
    expect(notificationSpy.showSuccess).toHaveBeenCalledWith('Post updated');
  });

  it('keeps the post visible while the reload after an edit is in flight', async () => {
    const updated = { ...POST_DTO, content: 'edited content' };
    const reload$ = new Subject<PostResponseDto>();
    postsApiSpy.editPost.and.returnValue(of(updated));
    postsApiSpy.getPostById.and.returnValue(reload$.asObservable());

    component.startEdit();
    component.draft.setValue('edited content');
    const saving = component.saveEdit();
    await settle();

    // `rxResource` is in the "reloading" state, which `isLoading` reports as
    // true. The already-rendered post must not be replaced by the skeleton.
    expect(component.isLoading()).toBeTrue();
    expect(component.post()).not.toBeNull();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.detail__skeleton')).toBeNull();
    expect(host.querySelector('.detail__article')).not.toBeNull();

    reload$.next(updated);
    reload$.complete();
    await saving;
    await settle();

    expect(host.querySelector('.detail__body')?.textContent).toContain(
      'edited content'
    );
  });

  it('should surface forbidden edits via the facade and stay in edit mode', async () => {
    const forbidden: AppError = { status: 403, handled: false };
    postsApiSpy.editPost.and.returnValue(throwError(() => forbidden));

    component.startEdit();
    component.draft.setValue('nope');
    await component.saveEdit();

    expect(errorFacadeSpy.handle).toHaveBeenCalledWith(
      forbidden,
      POST_ERROR_MAP['post-edit']
    );
    expect(component.editing()).toBeTrue();
  });

  it('asks before discarding an edit when going back', async () => {
    const alert = jasmine.createSpyObj('Alert', ['present', 'onDidDismiss']);
    alert.present.and.resolveTo();
    alert.onDidDismiss.and.resolveTo({ role: 'cancel' });
    alertControllerSpy.create.and.resolveTo(alert as never);
    component.startEdit();
    component.draft.setValue('half-written');

    await component.goBack();

    expect(alertControllerSpy.create).toHaveBeenCalledWith(
      jasmine.objectContaining({ header: 'Discard changes?' })
    );
    expect(navControllerSpy.back).not.toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
    expect(component.editing()).toBeTrue();
  });

  it('discards the edit and stays on the page after confirmation', async () => {
    const alert = jasmine.createSpyObj('Alert', ['present', 'onDidDismiss']);
    alert.present.and.resolveTo();
    alert.onDidDismiss.and.resolveTo({ role: 'destructive' });
    alertControllerSpy.create.and.resolveTo(alert as never);
    component.startEdit();
    component.draft.setValue('half-written');

    await component.goBack();

    expect(component.editing()).toBeFalse();
    expect(navControllerSpy.back).not.toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('exits the editor without leaving the page when going back untouched', async () => {
    component.startEdit();

    await component.goBack();

    expect(alertControllerSpy.create).not.toHaveBeenCalled();
    expect(component.editing()).toBeFalse();
    expect(navControllerSpy.back).not.toHaveBeenCalled();
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('asks before cancelling an edit with changes', async () => {
    const alert = jasmine.createSpyObj('Alert', ['present', 'onDidDismiss']);
    alert.present.and.resolveTo();
    alert.onDidDismiss.and.resolveTo({ role: 'cancel' });
    alertControllerSpy.create.and.resolveTo(alert as never);
    component.startEdit();
    component.draft.setValue('half-written');

    await component.cancelEdit();

    expect(alertControllerSpy.create).toHaveBeenCalledWith(
      jasmine.objectContaining({ header: 'Discard changes?' })
    );
    expect(component.editing()).toBeTrue();
  });

  it('discards the edit on cancel after confirmation', async () => {
    const alert = jasmine.createSpyObj('Alert', ['present', 'onDidDismiss']);
    alert.present.and.resolveTo();
    alert.onDidDismiss.and.resolveTo({ role: 'destructive' });
    alertControllerSpy.create.and.resolveTo(alert as never);
    component.startEdit();
    component.draft.setValue('half-written');

    await component.cancelEdit();

    expect(component.editing()).toBeFalse();
    expect(postsApiSpy.editPost).not.toHaveBeenCalled();
  });

  it('hints that the edit is still saving instead of leaving', async () => {
    const save$ = new Subject<PostResponseDto>();
    postsApiSpy.editPost.and.returnValue(save$);
    component.startEdit();
    component.draft.setValue('edited content');
    const saving = component.saveEdit();
    await settle();

    await component.goBack();

    expect(notificationSpy.showInfo).toHaveBeenCalledWith('Saving…');
    expect(component.editing()).toBeTrue();
    expect(navControllerSpy.back).not.toHaveBeenCalled();

    save$.next({ ...POST_DTO, content: 'edited content' });
    save$.complete();
    await saving;
    await settle();
  });

  it('goes back without prompting when no edit is in progress', async () => {
    await component.goBack();

    expect(alertControllerSpy.create).not.toHaveBeenCalled();
    expect(
      navControllerSpy.back.calls.any() ||
        routerSpy.navigateByUrl.calls.any()
    ).toBeTrue();
  });

  it('restores an unsaved draft after a same-route post change', async () => {
    component.startEdit();
    component.draft.setValue('half-written');

    routeParamMap$.next(convertToParamMap({ id: 'post-2' }));
    await settle();
    expect(component.editing()).toBeFalse();

    routeParamMap$.next(convertToParamMap({ id: 'post-1' }));
    await settle();
    component.startEdit();

    expect(component.editing()).toBeTrue();
    expect(component.draft.value).toBe('half-written');
  });

  it('should ask for confirmation before deleting', async () => {
    const present = jasmine.createSpy('present').and.resolveTo();
    alertControllerSpy.create.and.resolveTo({ present } as never);

    await component.askDelete();

    expect(alertControllerSpy.create).toHaveBeenCalledWith(
      jasmine.objectContaining({ header: 'Delete post?' })
    );
    expect(present).toHaveBeenCalled();
    expect(postsApiSpy.deletePost).not.toHaveBeenCalled();
  });

  it('should delete after confirm, update the feed and go back', async () => {
    const present = jasmine.createSpy('present').and.resolveTo();
    alertControllerSpy.create.and.resolveTo({ present } as never);
    postsApiSpy.deletePost.and.returnValue(of(void 0));
    feedService.prependPost({
      id: 'post-1',
      userProfilePic: '',
      userName: 'Tester',
      username: '',
      aboutPost: 'hello carousel',
      commentCount: 0,
      postImages: [],
      hasLiked: false,
    });

    await component.askDelete();
    const recent = alertControllerSpy.create.calls.mostRecent();
    const firstArg = recent?.args[0] as
      | { buttons?: { role?: string; handler?: () => void }[] }
      | undefined;
    const buttons = firstArg?.buttons ?? [];
    const destructive = buttons.find((b) => b.role === 'destructive');
    await destructive?.handler?.();
    await settle();

    expect(postsApiSpy.deletePost).toHaveBeenCalledWith('post-1');
    expect(feedService.posts().some((p) => p.id === 'post-1')).toBeFalse();
    expect(notificationSpy.showSuccess).toHaveBeenCalledWith('Post deleted');
    expect(
      navControllerSpy.back.calls.any() ||
        routerSpy.navigateByUrl.calls.any()
    ).toBeTrue();
  });

  it('should surface forbidden deletes via the facade and stay', async () => {
    postsApiSpy.deletePost.and.returnValue(
      throwError(() => ({ status: 403, handled: false }))
    );

    await component.deletePost();

    expect(errorFacadeSpy.handle).toHaveBeenCalledWith(
      jasmine.objectContaining({ status: 403 }),
      POST_ERROR_MAP['post-delete']
    );
    expect(navControllerSpy.back).not.toHaveBeenCalled();
  });

  it('should leave edit mode and show not-found when the post is gone', async () => {
    postsApiSpy.editPost.and.returnValue(
      throwError(() => ({ status: 404, handled: false }))
    );
    postsApiSpy.getPostById.and.returnValue(
      throwError(() => ({ status: 404, handled: false }))
    );

    component.startEdit();
    component.draft.setValue('gone');
    await component.saveEdit();
    await settle();

    expect(errorFacadeSpy.handle).toHaveBeenCalledWith(
      jasmine.objectContaining({ status: 404 }),
      POST_ERROR_MAP['post-edit']
    );
    expect(component.editing()).toBeFalse();
    expect(component.isNotFound()).toBeTrue();
  });

  it('should go back when deleting an already missing post', async () => {
    postsApiSpy.deletePost.and.returnValue(
      throwError(() => ({ status: 404, handled: false }))
    );
    feedService.prependPost({
      id: 'post-1',
      userProfilePic: '',
      userName: 'Tester',
      username: '',
      aboutPost: 'hello carousel',
      commentCount: 0,
      postImages: [],
      hasLiked: false,
    });

    await component.deletePost();

    expect(errorFacadeSpy.handle).toHaveBeenCalledWith(
      jasmine.objectContaining({ status: 404 }),
      POST_ERROR_MAP['post-delete']
    );
    expect(feedService.posts().some((p) => p.id === 'post-1')).toBeFalse();
    expect(
      navControllerSpy.back.calls.any() ||
        routerSpy.navigateByUrl.calls.any()
    ).toBeTrue();
  });

  it('should remove the post optimistically before the request resolves', async () => {
    const pending$ = new Subject<void>();
    postsApiSpy.deletePost.and.returnValue(pending$);
    feedService.prependPost({
      id: 'post-1',
      userProfilePic: '',
      userName: 'Tester',
      username: '',
      aboutPost: 'hello carousel',
      commentCount: 0,
      postImages: [],
      hasLiked: false,
    });

    const pendingDelete = component.deletePost();

    expect(feedService.posts().some((p) => p.id === 'post-1')).toBeFalse();
    expect(feedService.overrides().removedIds.has('post-1')).toBeTrue();

    pending$.next();
    pending$.complete();
    await pendingDelete;
  });

  it('should roll back the optimistic removal when the delete fails', async () => {
    postsApiSpy.deletePost.and.returnValue(
      throwError(() => ({ status: 500, handled: false }))
    );
    const original = {
      id: 'post-1',
      userProfilePic: '',
      userName: 'Tester',
      username: '',
      aboutPost: 'hello carousel',
      commentCount: 0,
      postImages: [],
      hasLiked: false,
    };
    feedService.prependPost(original);

    await component.deletePost();

    expect(feedService.overrides().removedIds.has('post-1')).toBeFalse();
    expect(feedService.posts().some((p) => p.id === 'post-1')).toBeTrue();
    expect(navControllerSpy.back).not.toHaveBeenCalled();
  });
});

describe('PostDetailPage navigation', () => {
  it('should clear a previous load error when navigating to another post', async () => {
    const routeParamMap$ = new BehaviorSubject(
      convertToParamMap({ id: 'post-1' })
    );
    const postsApiSpy = jasmine.createSpyObj('PostsApiService', [
      'getPostById',
      'getHashtagSuggestions',
    ]);
    postsApiSpy.getHashtagSuggestions.and.returnValue(of({ items: [] }));
    postsApiSpy.getPostById.and.callFake((id: string) =>
      id === 'post-1'
        ? throwError(() => ({ status: 500, handled: false } as AppError))
        : of({ ...POST_DTO, id })
    );

    const authSpy = jasmine.createSpyObj<AuthService>('AuthService', [], [
      'currentUser',
    ]);
    Object.defineProperty(authSpy, 'currentUser', {
      value: () => ({
        id: 'user-1',
        email: 'a@b.com',
        emailVerified: true,
        username: 'tester',
        displayName: 'Tester',
        avatarUrl: null,
      }),
    });

    await TestBed.configureTestingModule({
      imports: [PostDetailPage],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: routeParamMap$,
            snapshot: { paramMap: convertToParamMap({ id: 'post-1' }) },
          },
        },
        {
          provide: Router,
          useValue: jasmine.createSpyObj('Router', [
            'navigate',
            'navigateByUrl',
          ]),
        },
        {
          provide: NavController,
          useValue: jasmine.createSpyObj('NavController', ['back']),
        },
        {
          provide: AlertController,
          useValue: jasmine.createSpyObj('AlertController', ['create']),
        },
        {
          provide: NotificationService,
          useValue: jasmine.createSpyObj('NotificationService', [
            'showSuccess',
            'showInfo',
          ]),
        },
        { provide: PostsApiService, useValue: postsApiSpy },
        { provide: LikesApiService, useValue: jasmine.createSpyObj("LikesApiService", ["like", "unlike", "getLikedPosts"]) },
        { provide: SavesApiService, useValue: jasmine.createSpyObj("SavesApiService", ["save", "unsave", "getSavedPosts"]) },
        {
          provide: CommentsApiService,
          useValue: (() => {
            const spy = jasmine.createSpyObj("CommentsApiService", ["create", "reply", "getRoots", "getReplies", "remove"]);
            spy.getRoots.and.returnValue(of({ items: [], nextCursor: null }));
            spy.getReplies.and.returnValue(of({ items: [], nextCursor: null }));
            return spy;
          })(),
        },
        {
          provide: FeedApiService,
          useValue: jasmine.createSpyObj('FeedApiService', ['getFeed']),
        },
        { provide: AuthService, useValue: authSpy },
        {
          provide: ProfileApiService,
          useValue: jasmine.createSpyObj('ProfileApiService', {
            suggestUsernames: of({ items: [] }),
          }),
        },
        {
          provide: ErrorFacade,
          useValue: jasmine.createSpyObj('ErrorFacade', [
            'handle',
            'getMessage',
          ]),
        },
        {
          provide: LoggerService,
          useValue: jasmine.createSpyObj('LoggerService', [
            'error',
            'debug',
            'info',
            'warn',
          ]),
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(PostDetailPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    expect(component.postError()).not.toBeNull();
    expect(component.post()).toBeNull();

    routeParamMap$.next(convertToParamMap({ id: 'post-2' }));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    expect(component.postError()).toBeNull();
    expect(component.post()?.id).toBe('post-2');
    expect(postsApiSpy.getPostById).toHaveBeenCalledWith('post-2');
  });
});

describe('PostDetailPage as visitor', () => {
  it('should hide the owner menu for foreign posts', async () => {
    const routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    const postsApiSpy = jasmine.createSpyObj('PostsApiService', [
      'getPostById',
      'editPost',
      'deletePost',
      'getHashtagSuggestions',
    ]);
    postsApiSpy.getHashtagSuggestions.and.returnValue(of({ items: [] }));
    postsApiSpy.getPostById.and.returnValue(of(POST_DTO));

    const authSpy = jasmine.createSpyObj<AuthService>('AuthService', [], [
      'currentUser',
    ]);
    Object.defineProperty(authSpy, 'currentUser', {
      value: () => ({
        id: 'user-2',
        email: 'b@c.com',
        emailVerified: true,
        username: 'visitor',
        displayName: 'Visitor',
        avatarUrl: null,
      }),
    });

    await TestBed.configureTestingModule({
      imports: [PostDetailPage],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { paramMap: convertToParamMap({ id: 'post-1' }) },
          },
        },
        { provide: Router, useValue: routerSpy },
        {
          provide: NavController,
          useValue: jasmine.createSpyObj('NavController', ['back']),
        },
        {
          provide: AlertController,
          useValue: jasmine.createSpyObj('AlertController', ['create']),
        },
        {
          provide: NotificationService,
          useValue: jasmine.createSpyObj('NotificationService', [
            'showSuccess',
          ]),
        },
        { provide: PostsApiService, useValue: postsApiSpy },
        { provide: LikesApiService, useValue: jasmine.createSpyObj("LikesApiService", ["like", "unlike", "getLikedPosts"]) },
        { provide: SavesApiService, useValue: jasmine.createSpyObj("SavesApiService", ["save", "unsave", "getSavedPosts"]) },
        {
          provide: CommentsApiService,
          useValue: (() => {
            const spy = jasmine.createSpyObj("CommentsApiService", ["create", "reply", "getRoots", "getReplies", "remove"]);
            spy.getRoots.and.returnValue(of({ items: [], nextCursor: null }));
            spy.getReplies.and.returnValue(of({ items: [], nextCursor: null }));
            return spy;
          })(),
        },
        {
          provide: FeedApiService,
          useValue: jasmine.createSpyObj('FeedApiService', ['getFeed']),
        },
        { provide: AuthService, useValue: authSpy },
        {
          provide: ProfileApiService,
          useValue: jasmine.createSpyObj('ProfileApiService', {
            suggestUsernames: of({ items: [] }),
          }),
        },
        {
          provide: ErrorFacade,
          useValue: jasmine.createSpyObj('ErrorFacade', [
            'handle',
            'getMessage',
          ]),
        },
        {
          provide: LoggerService,
          useValue: jasmine.createSpyObj('LoggerService', [
            'error',
            'debug',
            'info',
            'warn',
          ]),
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(PostDetailPage);
    const component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    expect(component.isOwner()).toBeFalse();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '.detail__options-icon'
      )
    ).toBeNull();
  });
});

describe('parseImageIndex', () => {
  it('defaults to the first image for missing or invalid values', () => {
    expect(parseImageIndex(null)).toBe(0);
    expect(parseImageIndex('0')).toBe(0);
    expect(parseImageIndex('abc')).toBe(0);
    expect(parseImageIndex('-3')).toBe(0);
  });

  it('parses a positive image index', () => {
    expect(parseImageIndex('2')).toBe(2);
  });
});
