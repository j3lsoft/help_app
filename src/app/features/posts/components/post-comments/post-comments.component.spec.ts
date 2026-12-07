import {
  ComponentFixture,
  TestBed,
  fakeAsync,
  tick,
  waitForAsync,
} from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular/standalone';
import { AuthService } from '@features/auth/services/auth.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { LoggerService } from '@core/services/logger.service';
import { CommentResponseDto, PaginatedCommentsResponseDto } from '../../models/comment.dto';
import { CommentView } from '../../models/comment-view.model';
import { CommentsApiService } from '../../services/comments-api.service';
import { CommentsStore } from '../../services/comments.store';
import { PostsApiService } from '../../services/posts-api.service';
import { PostCommentsComponent } from './post-comments.component';

const VIEWER = {
  id: 'user-1',
  email: 'a@b.com',
  emailVerified: true,
  username: 'tester',
  displayName: 'Tester',
  avatarUrl: null,
};

const VIEWER_AUTHOR = {
  id: 'user-1',
  username: 'tester',
  displayName: 'Tester',
  avatarUrl: null,
};

function root(id: string, overrides: Partial<CommentView> = {}): CommentView {
  return {
    id,
    parentId: null,
    text: `Comment ${id}`,
    isRemoved: false,
    authorId: 'user-18',
    authorName: 'Ishan',
    authorUsername: 'ishankhatri',
    authorAvatar: '',
    createdAt: '2026-11-15T10:00:00Z',
    replyCount: 0,
    ...overrides,
  };
}

/** Server-shaped comment for the API stubs. */
function dto(
  id: string,
  overrides: Partial<CommentResponseDto> = {}
): CommentResponseDto {
  return {
    id,
    parentId: null,
    content: `Comment ${id}`,
    mentions: [],
    author: {
      id: 'user-18',
      username: 'ishankhatri',
      displayName: 'Ishan',
      avatarUrl: null,
    },
    createdAt: '2026-11-15T10:00:00Z',
    removedAt: null,
    replyCount: 0,
    ...overrides,
  };
}

describe('PostCommentsComponent', () => {
  let component: PostCommentsComponent;
  let fixture: ComponentFixture<PostCommentsComponent>;
  let api: jasmine.SpyObj<CommentsApiService>;
  let postsApi: jasmine.SpyObj<PostsApiService>;
  let profileApi: jasmine.SpyObj<ProfileApiService>;
  let errorFacade: jasmine.SpyObj<ErrorFacade>;
  let alertController: jasmine.SpyObj<AlertController>;
  let router: jasmine.SpyObj<Router>;
  let store: CommentsStore;

  beforeEach(waitForAsync(() => {
    api = jasmine.createSpyObj<CommentsApiService>('CommentsApiService', [
      'create',
      'reply',
      'getRoots',
      'getReplies',
      'remove',
    ]);
    api.getRoots.and.returnValue(of({ items: [dto('c1')], nextCursor: null }));
    api.getReplies.and.returnValue(of({ items: [], nextCursor: null }));
    postsApi = jasmine.createSpyObj<PostsApiService>('PostsApiService', [
      'getHashtagSuggestions',
    ]);
    postsApi.getHashtagSuggestions.and.returnValue(of({ items: [] }));
    profileApi = jasmine.createSpyObj<ProfileApiService>('ProfileApiService', [
      'suggestUsernames',
    ]);
    profileApi.suggestUsernames.and.returnValue(of({ items: [] }));
    errorFacade = jasmine.createSpyObj('ErrorFacade', ['handle', 'getMessage']);
    errorFacade.getMessage.and.returnValue('Check your comment and try again.');
    alertController = jasmine.createSpyObj('AlertController', ['create']);
    alertController.create.and.resolveTo({ present: () => Promise.resolve() } as never);
    router = jasmine.createSpyObj<Router>('Router', ['navigateByUrl', 'navigate']);

    const authSpy = jasmine.createSpyObj<AuthService>('AuthService', [], [
      'currentUser',
    ]);
    Object.defineProperty(authSpy, 'currentUser', {
      value: () => VIEWER,
    });

    TestBed.configureTestingModule({
      imports: [PostCommentsComponent],
      providers: [
        { provide: AuthService, useValue: authSpy },
        { provide: CommentsApiService, useValue: api },
        { provide: PostsApiService, useValue: postsApi },
        { provide: ErrorFacade, useValue: errorFacade },
        { provide: AlertController, useValue: alertController },
        { provide: Router, useValue: router },
        {
          provide: ProfileApiService,
          useValue: profileApi,
        },
        {
          provide: LoggerService,
          useValue: jasmine.createSpyObj('LoggerService', [
            'error',
            'warn',
            'info',
            'debug',
          ]),
        },
      ],
    }).compileComponents();

    store = TestBed.inject(CommentsStore);
    fixture = TestBed.createComponent(PostCommentsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('postId', 'post-1');
    fixture.detectChanges();
  }));

  afterEach(() => {
    document.documentElement.style.removeProperty('--keyboard-inset-bottom');
    document.documentElement.style.removeProperty('--keyboard-available-height');
  });

  function reEnter(postId: string): {
    fixture: ComponentFixture<PostCommentsComponent>;
    component: PostCommentsComponent;
  } {
    const nextFixture = TestBed.createComponent(PostCommentsComponent);
    nextFixture.componentRef.setInput('postId', postId);
    nextFixture.detectChanges();
    return { fixture: nextFixture, component: nextFixture.componentInstance };
  }

  it('loads the roots of the post from the comments store', () => {
    expect(api.getRoots).toHaveBeenCalledWith('post-1');
  });

  it('renders the loaded roots with author and relative time', () => {
    api.getRoots.and.returnValue(
      of({
        items: [
          {
            id: 'c1',
            parentId: null,
            content: 'Nice one...',
            mentions: [],
            author: {
              id: 'user-18',
              username: 'ishankhatri',
              displayName: 'Ishan',
              avatarUrl: null,
            },
            createdAt: '2026-11-15T10:00:00Z',
            removedAt: null,
            replyCount: 0,
          },
        ],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.comments__item').length).toBe(1);
    expect(host.textContent).toContain('Nice one...');
  });

  it('opens the commenter profile when the author name or avatar is tapped', () => {
    store.loadRoots('post-1');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const link = host.querySelector('.comments__author-link') as HTMLElement;
    expect(link).not.toBeNull();
    expect(link.getAttribute('aria-label')).toBe('View profile of Ishan');

    (link.querySelector('.comments__avatar-wrap') as HTMLElement).click();
    expect(router.navigate).toHaveBeenCalledWith([
      '/user-profile',
      'ishankhatri',
    ]);

    (link.querySelector('.comments__author') as HTMLElement).click();
    expect(router.navigate).toHaveBeenCalledTimes(2);
  });

  it('opens the Viewer profile when the commenter is the Viewer', () => {
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { author: VIEWER_AUTHOR })], nextCursor: null })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();

    const link = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__author-link'
    ) as HTMLElement;
    expect(link.getAttribute('aria-label')).toBe('Your profile');
    link.click();
    expect(router.navigate).toHaveBeenCalledWith(['/tabs/profile']);
  });

  it('keeps an author without a Username as a non-interactive placeholder', () => {
    api.getRoots.and.returnValue(
      of({
        items: [
          dto('c1', {
            author: {
              id: 'user-18',
              username: '',
              displayName: 'Nameless',
              avatarUrl: null,
            },
          }),
        ],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__author')?.textContent).toContain(
      'Nameless'
    );
    expect(host.querySelector('.comments__author-link')).toBeNull();
  });

  it('renders a tombstone without a profile link', () => {
    api.getRoots.and.returnValue(
      of({
        items: [
          dto('gone', {
            content: null,
            mentions: [],
            author: null,
            removedAt: '2026-11-15T12:00:00Z',
          }),
        ],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '.comments__author-link'
      )
    ).toBeNull();
  });

  it('shows a faithful skeleton while the first page is pending', () => {
    const pending = new Subject<PaginatedCommentsResponseDto>();
    api.getRoots.and.returnValue(pending);
    const { fixture: fresh, component: freshComponent } = reEnter('post-skel');
    expect(api.getRoots).toHaveBeenCalledWith('post-skel');

    const host = fresh.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.comments__skeleton-row').length).toBe(4);
    expect(host.querySelector('.comments__list')).toBeNull();

    api.getRoots.and.returnValue(
      of({ items: [dto('c-skel')], nextCursor: null })
    );
    store.loadRoots('post-skel');
    fresh.detectChanges();

    expect(host.querySelector('.comments__skeleton')).toBeNull();
    expect(freshComponent.count()).toBe(1);
  });

  it('opens the hashtag page when a token in a comment is tapped', () => {
    api.getRoots.and.returnValue(
      of({
        items: [
          {
            id: 'c1',
            parentId: null,
            content: 'Nice #travel',
            mentions: [],
            author: {
              id: 'user-18',
              username: 'ishankhatri',
              displayName: 'Ishan',
              avatarUrl: null,
            },
            createdAt: '2026-11-15T10:00:00Z',
            removedAt: null,
            replyCount: 0,
          },
        ],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();

    const token = (fixture.nativeElement as HTMLElement).querySelector(
      '.expandable-text__hashtag'
    ) as HTMLElement;
    token.click();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/hashtag/travel');
  });

  it('shows the username suggestions above the input without taking layout space', () => {
    component.mentionSuggestions.set([
      { id: 'u2', username: 'ana', displayName: 'Ana', avatarUrl: null },
    ]);
    fixture.detectChanges();

    const panel = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__suggestions'
    ) as HTMLElement;
    expect(panel).not.toBeNull();
    expect(getComputedStyle(panel).position).toBe('absolute');
  });

  describe('hashtag and mention autocomplete', () => {
    it('shows hashtag suggestions above the input while typing a #partial', fakeAsync(() => {
      postsApi.getHashtagSuggestions.and.returnValue(
        of({ items: ['travel', 'travels', 'travelbug', 'traveler', 'travels'] })
      );
      component.onDraftInput({
        target: { value: 'nice #tra', selectionStart: 9 },
      } as unknown as Event);
      tick(300);
      fixture.detectChanges();

      expect(postsApi.getHashtagSuggestions).toHaveBeenCalledWith('tra');
      const rows = (
        fixture.nativeElement as HTMLElement
      ).querySelectorAll('.comments__hashtags-row');
      // The endpoint returns up to 10; the comment composer caps at 3 rows.
      expect(rows.length).toBe(3);
      expect(rows[0].textContent).toContain('#travel');
    }));

    it('caps mention suggestions at three rows like the hashtag ones', fakeAsync(() => {
      profileApi.suggestUsernames.and.returnValue(
        of({
          items: [1, 2, 3, 4, 5].map((n) => ({
            id: `u${n}`,
            username: `user${n}`,
            displayName: `User ${n}`,
            avatarUrl: null,
          })),
        })
      );
      component.onDraftInput({
        target: { value: 'hi @us', selectionStart: 6 },
      } as unknown as Event);
      tick(300);

      expect(profileApi.suggestUsernames).toHaveBeenCalledWith('us');
      expect(component.mentionSuggestions().length).toBe(3);
    }));

    it('does not query hashtag suggestions for prefixes under two characters', fakeAsync(() => {
      component.onDraftInput({
        target: { value: 'nice #t', selectionStart: 7 },
      } as unknown as Event);
      tick(300);

      expect(postsApi.getHashtagSuggestions).not.toHaveBeenCalled();
      expect(component.hashtagSuggestions()).toEqual([]);
    }));

    it('completes the hashtag at the caret and keeps the trailing text', fakeAsync(() => {
      component.onDraftInput({
        target: { value: 'hola #tra mundo', selectionStart: 9 },
      } as unknown as Event);
      tick(300);

      component.applyHashtagSuggestion('travel');
      tick(300);

      expect(component.draft()).toBe('hola #travel mundo');
      expect(component.hashtagSuggestions()).toEqual([]);

      const host = fixture.nativeElement.querySelector('ion-textarea') as HTMLElement;
      const native = (host.shadowRoot?.querySelector('textarea') ??
        host.querySelector('textarea')) as HTMLTextAreaElement;
      expect(native.selectionStart).toBe(12);
    }));

  });

  it('highlights @username tokens in the comment draft but not email addresses', () => {
    component.onDraftInput({
      target: { value: 'hola @ana y hola@juan.com' },
    } as unknown as Event);
    fixture.detectChanges();

    const tokens = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.comments__mirror .mention-highlight__token'
    );
    expect(tokens.length).toBe(1);
    expect(tokens[0].textContent).toBe('@ana');
  });

  it('keeps the comment text visible over the mention mirror background', () => {
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__input'
    ) as HTMLElement;

    expect(getComputedStyle(input).getPropertyValue('--background').trim()).toBe(
      'transparent'
    );
  });

  it('keeps focus in the comment input after choosing a mention', fakeAsync(() => {
    component.onDraftInput({
      target: { value: 'hola @an', selectionStart: 8 },
    } as unknown as Event);
    tick(300);

    component.applyMentionSuggestion({
      id: 'u2',
      username: 'ana',
      displayName: 'Ana',
      avatarUrl: null,
    });
    tick(300);

    const host = fixture.nativeElement.querySelector('ion-textarea') as HTMLElement;
    const native = (host.shadowRoot?.querySelector('textarea') ??
      host.querySelector('textarea')) as HTMLTextAreaElement;
    expect(document.activeElement === host || document.activeElement === native).toBeTrue();
    expect(native.selectionStart).toBe(10);
  }));

  it('shows the retry row when the roots load fails', () => {
    api.getRoots.and.returnValue(
      throwError(() => ({ status: 503, handled: false }))
    );
    store.loadRoots('post-1');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__load-error')).not.toBeNull();
    expect(host.querySelector('.comments__retry')).not.toBeNull();
  });

  it('submits a root comment through the store and clears the draft', async () => {
    api.create.and.returnValue(of(dto('c-new')));
    store.setDraft('post-1', 'Mine');

    await component.submit();

    expect(api.create).toHaveBeenCalledWith('post-1', 'Mine');
    expect(component.draft()).toBe('');
    expect(component.composerError()).toBeNull();
    expect(component.status()).toBe('Comment posted');
    expect(store.thread('post-1')!.roots.items[0].id).toBe('c-new');
  });

  it('submits a reply when a parent is selected', async () => {
    api.reply.and.returnValue(of(dto('r1', { parentId: 'c1' })));

    component.startReply(root('c1', { replyCount: 1 }));
    store.setDraft('post-1', 'So true');
    await component.submit();

    expect(api.reply).toHaveBeenCalledWith('c1', 'So true');
    expect(component.replyTo()).toBeNull();
    expect(component.status()).toBe('Reply posted');
  });

  it('projects the create failure onto the composer instead of a toast', async () => {
    api.create.and.returnValue(
      throwError(() => ({ status: 422, code: 'COMMENT_CONTENT_TOO_LONG', handled: false }))
    );

    store.setDraft('post-1', 'Too long');
    await component.submit();

    expect(errorFacade.handle).not.toHaveBeenCalled();
    expect(component.composerError()).toBe(
      'Check your comment and try again.'
    );
    expect(component.status()).toBe('Check your comment and try again.');
    // The draft survives the failure.
    expect(component.draft()).toBe('Too long');
  });

  it('ignores empty or whitespace submissions', () => {
    store.setDraft('post-1', '   ');
    void component.submit();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('shows a spinner in the send button while the comment is posting', async () => {
    const pending = new Subject<CommentResponseDto>();
    api.create.and.returnValue(pending);
    store.setDraft('post-1', 'Mine');

    void component.submit();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__send ion-spinner')).not.toBeNull();

    pending.next(dto('c-pending'));
    pending.complete();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(host.querySelector('.comments__send ion-spinner')).toBeNull();
  });

  it('shows the reply target as a full-width strip above the input row', () => {
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    component.startReply(root('c1', { authorName: 'Bob Demo' }));
    fixture.detectChanges();

    const composer = host.querySelector('.comments__composer') as HTMLElement;
    const strip = composer.querySelector('.comments__replying') as HTMLElement;
    expect(strip).not.toBeNull();
    // The strip is the composer's own first row, not nested in the input
    // body: it carries only the label and the cancel control — no avatar,
    // the target already shows theirs next to their comment.
    expect(strip.parentElement).toBe(composer);
    expect(strip.querySelector('.comments__replying-avatar')).toBeNull();
    expect(strip.textContent).toContain('Replying to Bob Demo');
    expect(strip.querySelector('.comments__replying-cancel')).not.toBeNull();
    // The input row below keeps the Viewer's avatar and the textarea.
    expect(composer.querySelector('.comments__avatar-wrap')).not.toBeNull();
    expect(composer.querySelector('ion-textarea')).not.toBeNull();

    component.cancelReply();
    fixture.detectChanges();
    expect(
      (host.querySelector('.comments__composer') as HTMLElement).querySelector(
        '.comments__replying'
      )
    ).toBeNull();
  });

  it('highlights the comment the composer is replying to', () => {
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__node--replying')).toBeNull();

    component.startReply(root('c1'));
    fixture.detectChanges();

    expect(host.querySelector('.comments__node--replying')).not.toBeNull();
    component.cancelReply();
    fixture.detectChanges();
    expect(host.querySelector('.comments__node--replying')).toBeNull();
  });

  it('keeps the draft per post across re-entries in the session', () => {
    store.setDraft('post-1', 'Half-written thought');

    const { component: reentered } = reEnter('post-1');
    expect(reentered.draft()).toBe('Half-written thought');

    const { component: other } = reEnter('post-other');
    expect(other.draft()).toBe('');
  });

  it('renders a tombstone without author, actions or reply affordance conflict', () => {
    api.getRoots.and.returnValue(
      of({
        items: [
          {
            id: 'c-gone',
            parentId: null,
            content: null,
            mentions: [],
            author: null,
            createdAt: '2026-11-15T10:00:00Z',
            removedAt: '2026-11-15T12:00:00Z',
            replyCount: 2,
          },
        ],
        nextCursor: null,
      })
    );
    api.getReplies.and.returnValue(
      of({
        items: [dto('tr1', { parentId: 'c-gone' }), dto('tr2', { parentId: 'c-gone' })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('This comment was removed.');
    expect(host.querySelector('.comments__tombstone')).not.toBeNull();
    // Tombstones cannot receive replies, but their preloaded conversation
    // shows its first reply as a teaser with the rest folded behind the
    // affordance (tombstones included).
    expect(host.textContent).toContain('Comment tr1');
    expect(host.querySelector('.comments__more')?.textContent).toContain(
      'View 1 reply'
    );
  });

  it('shows a single preloaded reply inline with no expansion affordance', () => {
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 1 })], nextCursor: null })
    );
    api.getReplies.and.returnValue(
      of({ items: [dto('r1', { parentId: 'c1' })], nextCursor: null })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Comment r1');
    expect(host.querySelector('.comments__more')).toBeNull();
    expect(component.hasMoreReplies(root('c1', { replyCount: 1 }))).toBeFalse();
  });

  it('asks for confirmation before deleting and only for the viewer\u2019s own comments', async () => {
    await component.askRemove(root('c1', { authorId: 'user-18' }));
    expect(alertController.create).not.toHaveBeenCalled();

    await component.askRemove(root('c1', { authorId: 'user-1' }));
    expect(alertController.create).toHaveBeenCalled();
  });

  /** Loads a single root comment authored by the Viewer. */
  function loadOwnRoot(): void {
    api.getRoots.and.returnValue(
      of({
        items: [dto('c1', { author: { ...VIEWER_AUTHOR } })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
  }

  it('opens the delete confirmation when the viewer long-presses their own comment', fakeAsync(() => {
    loadOwnRoot();

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    node.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: 4,
        clientY: 4,
        bubbles: true,
      })
    );
    tick(500);

    expect(alertController.create).toHaveBeenCalled();
  }));

  it('does not open the delete confirmation on other people\u2019s comments', fakeAsync(() => {
    fixture.detectChanges(); // Default roots: c1 authored by Ishan.

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    node.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: 4,
        clientY: 4,
        bubbles: true,
      })
    );
    tick(500);

    expect(alertController.create).not.toHaveBeenCalled();
  }));

  it('cancels the hold-to-delete when the press is released early or drags', fakeAsync(() => {
    loadOwnRoot();

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    node.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: 4,
        clientY: 4,
        bubbles: true,
      })
    );
    tick(200);
    node.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 1,
        pointerType: 'touch',
        clientX: 4,
        clientY: 4,
        bubbles: true,
      })
    );
    tick(400);
    expect(alertController.create).not.toHaveBeenCalled();

    node.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 2,
        pointerType: 'touch',
        clientX: 4,
        clientY: 4,
        bubbles: true,
      })
    );
    node.dispatchEvent(
      new PointerEvent('pointermove', {
        pointerId: 2,
        pointerType: 'touch',
        clientX: 40,
        clientY: 4,
        bubbles: true,
      })
    );
    tick(500);
    expect(alertController.create).not.toHaveBeenCalled();
  }));

  it('opens the delete confirmation with Enter on the viewer\u2019s own comment', () => {
    loadOwnRoot();

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    expect(node.getAttribute('tabindex')).toBe('0');
    node.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );

    expect(alertController.create).toHaveBeenCalled();
  });

  it('opens the delete confirmation with Space on the viewer\u2019s own comment', () => {
    loadOwnRoot();

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    node.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true })
    );

    expect(alertController.create).toHaveBeenCalled();
  });

  it('leaves other people\u2019s comments out of the keyboard activation path', () => {
    fixture.detectChanges(); // Default roots: c1 authored by Ishan.

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    expect(node.getAttribute('tabindex')).toBeNull();
    node.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );

    expect(alertController.create).not.toHaveBeenCalled();
  });

  it('does not hijack Enter pressed on the Reply action inside a comment', () => {
    loadOwnRoot();

    const reply = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__action'
    ) as HTMLElement;
    reply.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
    );

    expect(alertController.create).not.toHaveBeenCalled();
  });

  it('offers no inline delete affordance on any comment', () => {
    loadOwnRoot();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__action--danger')).toBeNull();
    expect(host.textContent).not.toContain('Delete');
  });

  it('preloads the replies behind a comment and shows the first one as a teaser', () => {
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 2 })], nextCursor: null })
    );
    api.getReplies.and.returnValue(
      of({
        items: [dto('r1', { parentId: 'c1' }), dto('r2', { parentId: 'c1' })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(api.getReplies).toHaveBeenCalledWith('c1');
    expect(host.textContent).toContain('Comment r1');
    expect(host.textContent).not.toContain('Comment r2');
    expect(host.querySelector('.comments__more')?.textContent).toContain(
      'View 1 reply'
    );
  });

  it('does not retry a failed replies preload on its own', () => {
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 2 })], nextCursor: null })
    );
    api.getReplies.and.returnValue(
      throwError(() => ({ status: 503, handled: false }))
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    expect(api.getReplies).toHaveBeenCalledTimes(1);
    // The affordance remains as the manual retry.
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.comments__more')
    ).not.toBeNull();
  });

  it('retries the replies load manually from the affordance after a failure', () => {
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 1 })], nextCursor: null })
    );
    api.getReplies.and.returnValue(
      throwError(() => ({ status: 503, handled: false }))
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();
    expect(api.getReplies).toHaveBeenCalledTimes(1);

    api.getReplies.and.returnValue(
      of({ items: [dto('r1', { parentId: 'c1' })], nextCursor: null })
    );
    (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLButtonElement>('.comments__more')
      ?.click();
    fixture.detectChanges();

    expect(api.getReplies).toHaveBeenCalledTimes(2);
    expect(
      (fixture.nativeElement as HTMLElement).textContent
    ).toContain('Comment r1');
  });

  it('hands the deeper conversation to the thread view instead of rendering it', () => {
    const r1 = dto('r1', {
      parentId: 'c1',
      replyCount: 1,
      author: {
        id: 'user-31',
        username: 'mara',
        displayName: 'Mara',
        avatarUrl: null,
      },
    });
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 1 })], nextCursor: null })
    );
    api.getReplies.and.callFake((parentId: string) =>
      of({
        items: parentId === 'c1' ? [r1] : [dto('r2', { parentId: 'r1' })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    // Level 2 renders inline; its own children never do.
    expect(host.textContent).toContain('Comment r1');
    expect(host.textContent).not.toContain('Comment r2');
    expect(host.querySelector('.comments__list--nested')).not.toBeNull();
    expect(host.querySelector('.comments__list--nested-flat')).toBeNull();

    // The capped node's affordance opens the thread view.
    host.querySelector<HTMLButtonElement>('.comments__more')?.click();
    expect(router.navigateByUrl).toHaveBeenCalledWith(
      'comment-thread/post-1/r1',
      jasmine.objectContaining({
        state: jasmine.objectContaining({
          comment: jasmine.objectContaining({ id: 'r1' }),
        }),
      })
    );
  });

  it('hands a tombstone\u2019s surviving conversation to the thread view too', () => {
    const r1 = dto('r1', {
      parentId: 'c1',
      replyCount: 1,
      removedAt: '2026-11-15T12:00:00Z',
    });
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 1 })], nextCursor: null })
    );
    api.getReplies.and.callFake((parentId: string) =>
      of({
        items: parentId === 'c1' ? [r1] : [dto('r2', { parentId: 'r1' })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('This comment was removed.');
    expect(host.textContent).not.toContain('Comment r2');

    host.querySelector<HTMLButtonElement>('.comments__more')?.click();
    expect(router.navigateByUrl).toHaveBeenCalledWith(
      'comment-thread/post-1/r1',
      jasmine.anything()
    );
  });

  it('reveals the remaining preloaded replies when the viewer expands the thread', () => {
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 3 })], nextCursor: null })
    );
    api.getReplies.and.returnValue(
      of({
        items: [
          dto('r1', { parentId: 'c1' }),
          dto('r2', { parentId: 'c1' }),
          dto('r3', { parentId: 'c1' }),
        ],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Comment r1');
    expect(host.textContent).not.toContain('Comment r2');

    host.querySelector<HTMLButtonElement>('.comments__more')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Comment r2');
    expect(host.textContent).toContain('Comment r3');
    // Expand-only: once revealed, the thread stays open.
    expect(host.querySelector('.comments__more')).toBeNull();
  });

  it('pages further replies behind View more replies once expanded', () => {
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 3 })], nextCursor: null })
    );
    api.getReplies.and.callFake((parentId: string, options?: { cursor?: string }) =>
      options?.cursor
        ? of({
            items: [dto('r3', { parentId: 'c1' })],
            nextCursor: null,
          })
        : of({
            items: [dto('r1', { parentId: 'c1' }), dto('r2', { parentId: 'c1' })],
            nextCursor: 'cursor-1',
          })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('.comments__more')?.click();
    fixture.detectChanges();

    expect(host.querySelector('.comments__more')?.textContent).toContain(
      'View more replies'
    );

    host.querySelector<HTMLButtonElement>('.comments__more')?.click();
    fixture.detectChanges();

    expect(host.textContent).toContain('Comment r3');
    expect(host.querySelector('.comments__more')).toBeNull();
  });

  it('keeps the reply target while a replies preload settles in the background', () => {
    fixture.detectChanges(); // c1 loaded, no replies to preload.

    component.startReply(root('c1'));
    fixture.detectChanges();

    // A store mutation lands while the Viewer is composing: loading another
    // level of the tree must not reset the composer.
    api.getReplies.and.returnValue(
      of({ items: [dto('r1', { parentId: 'c1' })], nextCursor: null })
    );
    component.loadReplies(root('c1', { replyCount: 1 }));
    fixture.detectChanges();

    expect(component.replyTo()?.id).toBe('c1');
    expect(component.composerError()).toBeNull();
  });

  it('preloads only the root reply pages: cap-level children live in the thread view', () => {
    const r1 = dto('r1', { parentId: 'c1', replyCount: 1 });
    const r2 = dto('r2', { parentId: 'c1', replyCount: 1 });
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 2 })], nextCursor: null })
    );
    api.getReplies.and.callFake((parentId: string) =>
      of({
        items:
          parentId === 'c1'
            ? [r1, r2]
            : [dto('r3', { parentId })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    // The root's page preloads for the teaser; the replies themselves sit
    // at the visual cap, so their children belong to the thread view and
    // their pages are not fetched here.
    expect(api.getReplies).toHaveBeenCalledWith('c1');
    expect(api.getReplies).not.toHaveBeenCalledWith('r1');
    expect(api.getReplies).not.toHaveBeenCalledWith('r2');
  });

  it('marks only the removable comments with the gesture styling and focus', () => {
    fixture.detectChanges(); // Default roots: c1 authored by Ishan.

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__node--own')).toBeNull();

    loadOwnRoot();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        '.comments__node--own'
      )
    ).not.toBeNull();
  });

  it('suppresses the native context menu on own comments on coarse pointers', () => {
    loadOwnRoot();
    spyOn(window, 'matchMedia').and.returnValue({
      matches: true,
    } as MediaQueryList);

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
    });
    node.dispatchEvent(event);

    expect(event.defaultPrevented).toBeTrue();
  });

  it('keeps the native context menu for other people\u2019s comments', () => {
    fixture.detectChanges(); // Default roots: c1 authored by Ishan.
    spyOn(window, 'matchMedia').and.returnValue({
      matches: true,
    } as MediaQueryList);

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
    });
    node.dispatchEvent(event);

    expect(event.defaultPrevented).toBeFalse();
  });

  it('keeps the desktop right-click on fine pointers', () => {
    loadOwnRoot();
    spyOn(window, 'matchMedia').and.returnValue({
      matches: false,
    } as MediaQueryList);

    const node = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__node'
    ) as HTMLElement;
    const event = new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
    });
    node.dispatchEvent(event);

    expect(event.defaultPrevented).toBeFalse();
  });

  it('renders the thread root as the only top-level comment in thread view', () => {
    fixture.componentRef.setInput('threadRoot', root('r1', { replyCount: 1 }));
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.comments__item').length).toBe(1);
    expect(host.textContent).toContain('Comment r1');
    // Post roots are never loaded for a thread view.
    expect(api.getRoots).toHaveBeenCalledTimes(1);
  });

  it('keeps answering the thread root after every submission in thread view', async () => {
    fixture.componentRef.setInput('threadRoot', root('r0', { replyCount: 1 }));
    api.getReplies.and.returnValue(of({ items: [], nextCursor: null }));
    fixture.detectChanges();
    fixture.detectChanges();

    let created = 0;
    api.reply.and.callFake((parentId: string, content: string) => {
      created += 1;
      return of(dto(`new-reply-${created}`, { parentId, content }));
    });
    api.create.and.callFake(() =>
      of(dto('should-not-be-a-root-comment'))
    );

    store.setDraft('post-1', 'First reply');
    await component.submit();
    fixture.detectChanges();
    fixture.detectChanges();

    expect(api.reply).toHaveBeenCalledWith('r0', 'First reply');
    expect(api.create).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'First reply'
    );

    store.setDraft('post-1', 'Second reply');
    await component.submit();
    fixture.detectChanges();
    fixture.detectChanges();

    // The composer keeps answering the thread root: the second post is a
    // reply again, not an invisible Post root.
    expect(api.reply).toHaveBeenCalledWith('r0', 'Second reply');
    expect(api.create).not.toHaveBeenCalled();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Second reply'
    );
  });

  it('answers the thread root by default in thread view', () => {
    fixture.componentRef.setInput('threadRoot', root('r1', { replyCount: 1 }));
    fixture.detectChanges();

    expect(component.replyTo()?.id).toBe('r1');
  });

  it('preloads the thread root reply page in thread view', () => {
    fixture.componentRef.setInput('threadRoot', root('r1', { replyCount: 2 }));
    fixture.detectChanges();
    fixture.detectChanges();

    expect(api.getReplies).toHaveBeenCalledWith('r1');
  });

  it('bootstraps the thread state on a cold thread view of a fresh post', () => {
    // Re-entering on a post the session never opened: no roots loaded, no
    // thread state, yet the root's reply page must still preload.
    fixture.componentRef.setInput('postId', 'post-fresh');
    fixture.componentRef.setInput('threadRoot', root('r9', { replyCount: 2 }));
    fixture.detectChanges();
    fixture.detectChanges();

    expect(api.getRoots).not.toHaveBeenCalledWith('post-fresh');
    expect(api.getReplies).toHaveBeenCalledWith('r9');
  });

  it('hides the composer when the thread root is a tombstone', () => {
    api.getReplies.and.returnValue(
      of({
        items: [dto('r1', { parentId: 'r-gone' }), dto('r2', { parentId: 'r-gone' })],
        nextCursor: null,
      })
    );
    fixture.componentRef.setInput(
      'threadRoot',
      root('r-gone', { replyCount: 2, isRemoved: true })
    );
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__composer')).toBeNull();
    // The conversation stays readable: its replies render in full.
    expect(host.textContent).toContain('Comment r1');
    expect(host.textContent).toContain('Comment r2');
  });

  it('lays the comment out like a social feed row: author inline, meta under, 32px avatar', () => {
    fixture.detectChanges(); // Default roots: c1 authored by Ishan.

    const host = fixture.nativeElement as HTMLElement;
    const text = host.querySelector('.comments__text') as HTMLElement;
    const author = host.querySelector('.comments__author') as HTMLElement;
    const meta = host.querySelector('.comments__meta') as HTMLElement;

    // The author leads the text paragraph, not a stacked header.
    expect(text.contains(author)).toBeTrue();
    expect(text.textContent).toContain('Ishan');
    // The meta row carries the time and the reply action, nothing else.
    expect(meta.querySelector('.comments__time')).not.toBeNull();
    expect(meta.querySelector('.comments__action')?.textContent).toContain(
      'Reply'
    );
    expect(meta.querySelector('.comments__author')).toBeNull();

    // Feed rows use the smaller avatar; the composer matches the send
    // button's 48px so the row reads balanced.
    const rowAvatar = host.querySelector(
      '.comments__node .comments__avatar-wrap'
    ) as HTMLElement;
    expect(Math.round(parseFloat(getComputedStyle(rowAvatar).width))).toBe(32);
    const composerAvatar = host.querySelector(
      '.comments__composer .comments__avatar-wrap'
    ) as HTMLElement;
    expect(Math.round(parseFloat(getComputedStyle(composerAvatar).width))).toBe(
      48
    );
  });

  it('centers the composer avatar against the input row', () => {
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const avatar = host.querySelector(
      '.comments__composer .comments__avatar-wrap'
    ) as HTMLElement;
    expect(getComputedStyle(avatar).alignSelf).toBe('center');
  });

  it('presents the replies affordance as plain text, not a pill', () => {
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 2 })], nextCursor: null })
    );
    api.getReplies.and.returnValue(
      of({
        items: [dto('r1', { parentId: 'c1' }), dto('r2', { parentId: 'c1' })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();
    fixture.detectChanges();

    const more = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__more'
    ) as HTMLElement;
    expect(more).not.toBeNull();
    const cs = getComputedStyle(more);
    expect(cs.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(cs.borderRadius).toBe('0px');
  });

  it('shows every direct reply immediately in the thread view, no reveal affordance', () => {
    api.getReplies.and.returnValue(
      of({
        items: [
          dto('r1', { parentId: 'r0' }),
          dto('r2', { parentId: 'r0' }),
        ],
        nextCursor: null,
      })
    );
    fixture.componentRef.setInput('threadRoot', root('r0', { replyCount: 2 }));
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Comment r1');
    expect(host.textContent).toContain('Comment r2');
    expect(host.querySelector('.comments__more')).toBeNull();
  });

  it('pages the thread root replies automatically until the cursor is exhausted', () => {
    api.getReplies.and.callFake(
      (parentId: string, options?: { cursor?: string }) =>
        parentId !== 'r0'
          ? of({ items: [], nextCursor: null })
          : options?.cursor
            ? of({ items: [dto('r2', { parentId: 'r0' })], nextCursor: null })
            : of({ items: [dto('r1', { parentId: 'r0' })], nextCursor: 'cur-1' })
    );
    fixture.componentRef.setInput('threadRoot', root('r0', { replyCount: 2 }));
    fixture.detectChanges();
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Comment r1');
    expect(host.textContent).toContain('Comment r2');
    expect(api.getReplies).toHaveBeenCalledWith('r0');
    expect(api.getReplies).toHaveBeenCalledWith('r0', { cursor: 'cur-1' });
    expect(host.querySelector('.comments__more')).toBeNull();
  });

  it('stops paging on a failure and offers a retry that resumes', () => {
    let failNextPage = true;
    api.getReplies.and.callFake(
      (parentId: string, options?: { cursor?: string }) =>
        parentId !== 'r0'
          ? of({ items: [], nextCursor: null })
          : options?.cursor
            ? failNextPage
              ? throwError(() => ({ status: 503, handled: false }))
              : of({ items: [dto('r2', { parentId: 'r0' })], nextCursor: null })
            : of({ items: [dto('r1', { parentId: 'r0' })], nextCursor: 'cur-1' })
    );
    fixture.componentRef.setInput('threadRoot', root('r0', { replyCount: 2 }));
    fixture.detectChanges();
    fixture.detectChanges();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Comment r1');
    const retry = host.querySelector('.comments__more') as HTMLButtonElement;
    expect(retry?.textContent).toContain('Retry');

    failNextPage = false;
    retry.click();
    fixture.detectChanges();
    fixture.detectChanges();

    expect(host.textContent).toContain('Comment r2');
    expect(host.querySelector('.comments__more')).toBeNull();
  });

  it('deletes a leaf comment through the store', async () => {
    api.getRoots.and.returnValue(
      of({
        items: [dto('c1', { author: { ...VIEWER_AUTHOR } })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    api.remove.and.returnValue(of(void 0));

    await component.remove(root('c1', { authorId: 'user-1' }));

    expect(api.remove).toHaveBeenCalledWith('c1');
    expect(store.thread('post-1')!.roots.items.length).toBe(0);
  });

  it('surfaces the delete failure through the error facade', async () => {
    api.getRoots.and.returnValue(
      of({
        items: [dto('c1', { author: { ...VIEWER_AUTHOR } })],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    api.remove.and.returnValue(
      throwError(() => ({ status: 503, handled: false }))
    );

    await component.remove(root('c1', { authorId: 'user-1' }));

    expect(errorFacade.handle).toHaveBeenCalled();
    expect(store.thread('post-1')!.roots.items.length).toBe(1);
  });

  it('keeps the send button disabled until the draft has text', () => {
    const host = fixture.nativeElement as HTMLElement;
    const send = host.querySelector('.comments__send') as HTMLButtonElement;

    expect(send.disabled).toBeTrue();

    store.setDraft('post-1', 'Nice');
    fixture.detectChanges();

    expect(send.disabled).toBeFalse();
  });

  it('sticks the composer at the bottom, after the comments list', () => {
    const host = fixture.nativeElement as HTMLElement;
    const composer = host.querySelector('.comments__composer') as HTMLElement;
    const list = host.querySelector('.comments__list') as HTMLElement;

    expect(composer).not.toBeNull();
    expect(list).not.toBeNull();
    expect(
      list.compareDocumentPosition(composer) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(getComputedStyle(composer).position).toBe('fixed');
  });

  it('keeps the placeholder and the caret visible over the transparent text mirror', () => {
    const input = (fixture.nativeElement as HTMLElement).querySelector(
      'ion-textarea'
    ) as HTMLElement;
    const style = getComputedStyle(input);

    expect(style.getPropertyValue('--placeholder-color').trim()).not.toBe('');
    expect(style.getPropertyValue('--placeholder-color').trim()).not.toBe(
      'transparent'
    );
    expect(style.caretColor).not.toBe('transparent');
    expect(style.caretColor).not.toBe('rgba(0, 0, 0, 0)');
  });

  it('lifts the sticky composer by the keyboard inset published on the root', () => {
    const composer = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__composer'
    ) as HTMLElement;

    document.documentElement.style.setProperty('--keyboard-inset-bottom', '320px');
    fixture.detectChanges();

    expect(parseFloat(getComputedStyle(composer).bottom)).toBeGreaterThanOrEqual(320);
  });

  it('caps the suggestion panel to the space above the lifted composer', () => {
    component.mentionSuggestions.set([
      { id: 'u1', username: 'ishan', displayName: 'Ishan', avatarUrl: null },
    ]);
    document.documentElement.style.setProperty(
      '--keyboard-available-height',
      '120px'
    );
    fixture.detectChanges();

    const panel = (fixture.nativeElement as HTMLElement).querySelector(
      '.comments__suggestions'
    ) as HTMLElement;

    expect(panel).not.toBeNull();
    expect(getComputedStyle(panel).maxHeight).toBe('120px');
  });

  it('centers the composer controls vertically with a compact bottom padding', () => {
    const host = fixture.nativeElement as HTMLElement;
    const composer = host.querySelector('.comments__composer') as HTMLElement;
    const send = composer.querySelector('.comments__send') as HTMLElement;
    const avatar = composer.querySelector('.comments__avatar-wrap') as HTMLElement;

    const box = composer.getBoundingClientRect();
    const mid = (e: HTMLElement): number => {
      const r = e.getBoundingClientRect();
      return r.top + r.height / 2;
    };
    expect(getComputedStyle(composer).alignItems).toBe('center');
    expect(getComputedStyle(send).alignSelf).toBe('center');
    expect(getComputedStyle(avatar).alignSelf).toBe('center');
    expect(getComputedStyle(composer).paddingTop).toBe(getComputedStyle(composer).paddingBottom);
    expect(Math.abs(mid(send) - (box.top + box.height / 2))).toBeLessThan(1.5);
    expect(Math.abs(mid(avatar) - (box.top + box.height / 2))).toBeLessThan(1.5);
  });



  it('reserves the measured band height, including the Reply strip', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const thread = host.querySelector('.comments__thread') as HTMLElement;
    const composer = host.querySelector('.comments__composer') as HTMLElement;
    const restingHeight = composer.getBoundingClientRect().height;
    const restingPadding = parseFloat(getComputedStyle(thread).paddingBottom);

    expect(restingHeight).toBeGreaterThan(0);
    expect(restingPadding).toBeGreaterThanOrEqual(restingHeight);

    component.startReply(root('c1', { authorName: 'Bob Demo' }));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();

    expect(composer.getBoundingClientRect().height).toBeGreaterThan(restingHeight);
    expect(parseFloat(getComputedStyle(thread).paddingBottom)).toBeGreaterThan(
      restingPadding
    );
  });

  it('draws a full-width separator without moving the composer controls', () => {
    const host = fixture.nativeElement as HTMLElement;
    const composer = host.querySelector('.comments__composer') as HTMLElement;
    const before = getComputedStyle(composer, '::before');
    const input = composer.querySelector('ion-textarea') as HTMLElement;

    expect(getComputedStyle(composer).borderTopWidth).toBe('0px');
    expect(parseFloat(before.width)).toBeGreaterThanOrEqual(window.innerWidth - 1);
    expect(parseFloat(getComputedStyle(input).getPropertyValue('--padding-top'))).toBeGreaterThan(0);
    expect(parseFloat(getComputedStyle(input).getPropertyValue('--padding-bottom'))).toBeGreaterThan(0);
  });

  it('should not render a comments heading or count above the composer', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__header')).toBeNull();
    expect(host.querySelector('.comments__title')).toBeNull();
    expect(host.querySelector('.comments__count')).toBeNull();
  });

  it('should show the viewer fallback initial behind the composer avatar', () => {
    const host = fixture.nativeElement as HTMLElement;
    const fallback = host.querySelector(
      '.comments__composer .comments__avatar-fallback'
    );
    expect(fallback?.textContent?.trim()).toBe('T');
  });

  it('should submit on Enter without shift', async () => {
    api.create.and.returnValue(of(dto('c-enter')));

    store.setDraft('post-1', 'Sent with Enter');
    const event = {
      key: 'Enter',
      shiftKey: false,
      isComposing: false,
      preventDefault: jasmine.createSpy('preventDefault'),
    } as unknown as KeyboardEvent;

    void component.onKeydown(event);
    await fixture.whenStable();

    expect(event.preventDefault).toHaveBeenCalled();
    expect(component.draft()).toBe('');
  });

  it('should keep Shift+Enter for newlines', () => {
    store.setDraft('post-1', 'Line one');
    const event = {
      key: 'Enter',
      shiftKey: true,
      isComposing: false,
      preventDefault: jasmine.createSpy('preventDefault'),
    } as unknown as KeyboardEvent;

    component.onKeydown(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(store.draft('post-1')).toBe('Line one');
  });
});
