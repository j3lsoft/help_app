import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AlertController } from '@ionic/angular/standalone';
import { AuthService } from '@features/auth/services/auth.service';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { LoggerService } from '@core/services/logger.service';
import { CommentResponseDto } from '../../models/comment.dto';
import { CommentView } from '../../models/comment-view.model';
import { CommentsApiService } from '../../services/comments-api.service';
import { CommentsStore } from '../../services/comments.store';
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
  let errorFacade: jasmine.SpyObj<ErrorFacade>;
  let alertController: jasmine.SpyObj<AlertController>;

  beforeEach(waitForAsync(() => {
    api = jasmine.createSpyObj<CommentsApiService>('CommentsApiService', [
      'create',
      'reply',
      'getRoots',
      'getReplies',
      'remove',
    ]);
    api.getRoots.and.returnValue(
      of({ items: [dto('c1')], nextCursor: null })
    );
    api.getReplies.and.returnValue(of({ items: [], nextCursor: null }));
    errorFacade = jasmine.createSpyObj('ErrorFacade', ['handle', 'getMessage']);
    errorFacade.getMessage.and.returnValue('Check your comment and try again.');
    alertController = jasmine.createSpyObj('AlertController', ['create']);
    alertController.create.and.resolveTo({ present: () => Promise.resolve() } as never);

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
        { provide: ErrorFacade, useValue: errorFacade },
        { provide: AlertController, useValue: alertController },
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

    fixture = TestBed.createComponent(PostCommentsComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('postId', 'post-1');
    fixture.detectChanges();
  }));

  it('loads the roots of the post from the comments store', () => {
    expect(api.getRoots).toHaveBeenCalledWith('post-1');
  });

  it('renders the loaded roots with author and relative time', () => {
    const store = TestBed.inject(CommentsStore);
    api.getRoots.and.returnValue(
      of({
        items: [
          {
            id: 'c1',
            parentId: null,
            content: 'Nice one...',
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

  it('shows the retry row when the roots load fails', () => {
    api.getRoots.and.returnValue(
      throwError(() => ({ status: 503, handled: false }))
    );
    TestBed.inject(CommentsStore).loadRoots('post-1');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__load-error')).not.toBeNull();
    expect(host.querySelector('.comments__retry')).not.toBeNull();
  });

  it('submits a root comment through the store and clears the draft', async () => {
    api.create.and.returnValue(
      of({
        id: 'c-new',
        parentId: null,
        content: 'Mine',
        author: {
          id: 'user-1',
          username: 'tester',
          displayName: 'Tester',
          avatarUrl: null,
        },
        createdAt: '2026-11-15T11:00:00Z',
        removedAt: null,
        replyCount: 0,
      })
    );

    component.draft.set('Mine');
    await component.submit();

    expect(api.create).toHaveBeenCalledWith('post-1', 'Mine');
    expect(component.draft()).toBe('');
    expect(component.composerError()).toBeNull();
    const items = TestBed.inject(CommentsStore).thread('post-1')!.roots.items;
    expect(items[0].id).toBe('c-new');
  });

  it('submits a reply when a parent is selected', async () => {
    const store = TestBed.inject(CommentsStore);
    api.getRoots.and.returnValue(
      of({ items: [], nextCursor: null })
    );
    api.reply.and.returnValue(
      of({
        id: 'r1',
        parentId: 'c1',
        content: 'So true',
        author: { id: 'user-1', username: 'tester', displayName: 'Tester', avatarUrl: null },
        createdAt: '2026-11-15T11:00:00Z',
        removedAt: null,
        replyCount: 0,
      })
    );

    component.startReply(root('c1', { replyCount: 1 }));
    component.draft.set('So true');
    await component.submit();

    expect(api.reply).toHaveBeenCalledWith('c1', 'So true');
    expect(component.replyTo()).toBeNull();
  });

  it('projects the create failure onto the composer instead of a toast', async () => {
    api.create.and.returnValue(
      throwError(() => ({ status: 422, code: 'COMMENT_CONTENT_TOO_LONG', handled: false }))
    );

    component.draft.set('Too long');
    await component.submit();

    expect(errorFacade.handle).not.toHaveBeenCalled();
    expect(component.composerError()).toBe(
      'Check your comment and try again.'
    );
  });

  it('ignores empty or whitespace submissions', () => {
    component.draft.set('   ');
    void component.submit();
    expect(api.create).not.toHaveBeenCalled();
  });

  it('renders a tombstone without author, actions or reply affordance conflict', () => {
    const store = TestBed.inject(CommentsStore);
    api.getRoots.and.returnValue(
      of({
        items: [
          {
            id: 'c-gone',
            parentId: null,
            content: null,
            author: null,
            createdAt: '2026-11-15T10:00:00Z',
            removedAt: '2026-11-15T12:00:00Z',
            replyCount: 2,
          },
        ],
        nextCursor: null,
      })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('This comment was removed.');
    expect(host.querySelector('.comments__tombstone')).not.toBeNull();
    // Tombstones cannot receive replies, but their loaded conversation stays.
    expect(host.querySelector('.comments__more')?.textContent).toContain(
      'View 2 replies'
    );
  });

  it('lazily loads one level of replies through the replyCount affordance', async () => {
    const store = TestBed.inject(CommentsStore);
    api.getRoots.and.returnValue(
      of({ items: [dto('c1', { replyCount: 1 })], nextCursor: null })
    );
    store.loadRoots('post-1');
    fixture.detectChanges();

    let host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.comments__more')?.textContent).toContain(
      'View 1 reply'
    );

    api.getReplies.and.returnValue(
      of({
        items: [dto('r1', { parentId: 'c1' })],
        nextCursor: null,
      })
    );
    component.loadReplies(root('c1', { replyCount: 1 }));
    fixture.detectChanges();

    host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Comment r1');
    expect(component.hasMoreReplies(root('c1', { replyCount: 1 }))).toBeFalse();
  });

  it('asks for confirmation before deleting and only for the viewer\u2019s own comments', async () => {
    await component.askRemove(root('c1', { authorId: 'user-18' }));
    expect(alertController.create).not.toHaveBeenCalled();

    await component.askRemove(root('c1', { authorId: 'user-1' }));
    expect(alertController.create).toHaveBeenCalled();
  });

  it('deletes a leaf comment through the store', async () => {
    const store = TestBed.inject(CommentsStore);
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
    const store = TestBed.inject(CommentsStore);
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

    component.draft.set('Nice');
    fixture.detectChanges();

    expect(send.disabled).toBeFalse();
  });

  it('should place the composer above the comments list', () => {
    const host = fixture.nativeElement as HTMLElement;
    const composer = host.querySelector('.comments__composer') as HTMLElement;
    const list = host.querySelector('.comments__list') as HTMLElement;

    expect(composer).not.toBeNull();
    expect(list).not.toBeNull();
    expect(
      composer.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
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
    api.create.and.returnValue(
      of({
        id: 'c-enter',
        parentId: null,
        content: 'Sent with Enter',
        author: { id: 'user-1', username: 'tester', displayName: 'Tester', avatarUrl: null },
        createdAt: '2026-11-15T11:00:00Z',
        removedAt: null,
        replyCount: 0,
      })
    );

    component.draft.set('Sent with Enter');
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
    component.draft.set('Line one');
    const event = {
      key: 'Enter',
      shiftKey: true,
      isComposing: false,
      preventDefault: jasmine.createSpy('preventDefault'),
    } as unknown as KeyboardEvent;

    component.onKeydown(event);

    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(component.draft()).toBe('Line one');
  });
});
