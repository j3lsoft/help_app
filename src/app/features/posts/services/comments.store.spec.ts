import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AppError } from '@core/models/app-error.model';
import { LoggerService } from '@core/services/logger.service';
import { CommentResponseDto } from '../models/comment.dto';
import { CommentView } from '../models/comment-view.model';
import { CommentsApiService } from './comments-api.service';
import { CommentsStore, CommentThreadState } from './comments.store';

function commentDto(overrides: Partial<CommentResponseDto> = {}): CommentResponseDto {
  return {
    id: 'comment-1',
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
    ...overrides,
  };
}

describe('CommentsStore', () => {
  let store: CommentsStore;
  let api: jasmine.SpyObj<CommentsApiService>;

  function thread(postId = 'post-1'): CommentThreadState {
    const state = store.thread(postId);
    expect(state).toBeTruthy();
    return state!;
  }

  beforeEach(() => {
    api = jasmine.createSpyObj<CommentsApiService>('CommentsApiService', [
      'create',
      'reply',
      'getRoots',
      'getReplies',
      'remove',
    ]);
    TestBed.configureTestingModule({
      providers: [
        { provide: CommentsApiService, useValue: api },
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
    });
    store = TestBed.inject(CommentsStore);
  });

  it('loads the first page of roots eagerly', () => {
    api.getRoots.and.returnValue(
      of({
        items: [commentDto({ id: 'c1' }), commentDto({ id: 'c2' })],
        nextCursor: 'cursor-2',
      })
    );

    store.ensureRoots('post-1');

    const state = thread();
    expect(api.getRoots).toHaveBeenCalledWith('post-1');
    expect(state.roots.items.map((c) => c.id)).toEqual(['c1', 'c2']);
    expect(state.roots.cursor).toBe('cursor-2');
    expect(state.roots.loaded).toBeTrue();
    expect(state.roots.loading).toBeFalse();
    expect(state.loadError).toBeNull();
  });

  it('does not re-fetch roots that already loaded', () => {
    api.getRoots.and.returnValue(of({ items: [], nextCursor: null }));
    store.ensureRoots('post-1');
    store.ensureRoots('post-1');

    expect(api.getRoots).toHaveBeenCalledTimes(1);
  });

  it('keeps the load failure inline for a retry', () => {
    const failure: AppError = { status: 503, handled: false };
    api.getRoots.and.returnValue(throwError(() => failure));

    store.ensureRoots('post-1');
    expect(thread().loadError).toBe(failure);
    expect(thread().roots.loading).toBeFalse();

    api.getRoots.and.returnValue(of({ items: [commentDto()], nextCursor: null }));
    store.loadRoots('post-1');
    expect(thread().loadError).toBeNull();
    expect(thread().roots.items.length).toBe(1);
  });

  it('appends the next page of roots through the keyset cursor', () => {
    api.getRoots.and.returnValue(of({ items: [commentDto({ id: 'c1' })], nextCursor: 'cursor-2' }));
    store.loadRoots('post-1');

    api.getRoots.and.returnValue(of({ items: [commentDto({ id: 'c3' })], nextCursor: null }));
    store.loadMoreRoots('post-1');

    expect(thread().roots.items.map((c) => c.id)).toEqual(['c1', 'c3']);
    expect(thread().roots.cursor).toBeNull();
  });

  it('ignores loadMoreRoots without a cursor', () => {
    api.getRoots.and.returnValue(of({ items: [], nextCursor: null }));
    store.loadRoots('post-1');
    store.loadMoreRoots('post-1');

    expect(api.getRoots).toHaveBeenCalledTimes(1);
  });

  it('loads replies of one comment, oldest first', () => {
    api.getRoots.and.returnValue(
      of({ items: [commentDto({ id: 'c1', replyCount: 2 })], nextCursor: null })
    );
    store.ensureRoots('post-1');

    api.getReplies.and.returnValue(
      of({
        items: [
          commentDto({ id: 'r1', parentId: 'c1', createdAt: '2026-11-15T11:00:00Z' }),
          commentDto({ id: 'r2', parentId: 'c1', createdAt: '2026-11-15T12:00:00Z' }),
        ],
        nextCursor: null,
      })
    );
    store.loadReplies('post-1', thread().roots.items[0]);

    expect(store.repliesOf('post-1', 'c1').map((c) => c.id)).toEqual(['r1', 'r2']);
    expect(thread().replies['c1'].loaded).toBeTrue();
  });

  it('prepends a created root comment: the server answer settles the tree', async () => {
    api.getRoots.and.returnValue(of({ items: [commentDto({ id: 'c1' })], nextCursor: null }));
    store.ensureRoots('post-1');

    api.create.and.returnValue(of(commentDto({ id: 'c-new' })));
    await store.createComment('post-1', 'Mine');

    expect(thread().roots.items.map((c) => c.id)).toEqual(['c-new', 'c1']);
    expect(store.visibleDelta('post-1')).toBe(1);
    expect(thread().creating).toBeFalse();
  });

  it('appends a created reply and bumps the parent replyCount at any depth', async () => {
    // Root c1 with a loaded reply r1, and r1 itself has its own loaded page.
    api.getRoots.and.returnValue(
      of({ items: [commentDto({ id: 'c1', replyCount: 1 })], nextCursor: null })
    );
    store.ensureRoots('post-1');
    api.getReplies.and.callFake((commentId: string) =>
      of(
        commentId === 'c1'
          ? {
              items: [commentDto({ id: 'r1', parentId: 'c1', replyCount: 1 })],
              nextCursor: null,
            }
          : { items: [], nextCursor: null }
      )
    );
    store.loadReplies('post-1', thread().roots.items[0]);
    store.loadReplies('post-1', store.repliesOf('post-1', 'c1')[0]);

    api.reply.and.returnValue(of(commentDto({ id: 'r1-new', parentId: 'r1' })));
    await store.createComment('post-1', 'deep', store.repliesOf('post-1', 'c1')[0]);

    expect(store.repliesOf('post-1', 'r1').map((c) => c.id)).toEqual(['r1-new']);
    expect(store.repliesOf('post-1', 'c1')[0].replyCount).toBe(2);
    expect(store.visibleDelta('post-1')).toBe(1);
  });

  it('only bumps the parent replyCount when its replies are not loaded yet', async () => {
    api.getRoots.and.returnValue(
      of({ items: [commentDto({ id: 'c1', replyCount: 1 })], nextCursor: null })
    );
    store.ensureRoots('post-1');

    api.reply.and.returnValue(of(commentDto({ id: 'r1', parentId: 'c1' })));
    await store.createComment('post-1', 'first reply', thread().roots.items[0]);

    expect(thread().replies['c1']).toBeUndefined();
    expect(thread().roots.items[0].replyCount).toBe(2);
  });

  it('leaves the tree untouched and throws when the create fails', async () => {
    api.getRoots.and.returnValue(of({ items: [commentDto({ id: 'c1' })], nextCursor: null }));
    store.ensureRoots('post-1');
    api.create.and.returnValue(
      throwError(() => ({ status: 422, code: 'EMPTY_COMMENT_CONTENT', handled: false }))
    );

    await expectAsync(store.createComment('post-1', '   ')).toBeRejected();

    const state = thread();
    expect(state.roots.items.length).toBe(1);
    expect(state.creating).toBeFalse();
    expect(state.visibleDelta).toBe(0);
  });

  it('removes a leaf root entirely', async () => {
    api.getRoots.and.returnValue(of({ items: [commentDto({ id: 'c1' })], nextCursor: null }));
    store.ensureRoots('post-1');
    api.remove.and.returnValue(of(void 0));

    await store.removeComment('post-1', thread().roots.items[0]);

    expect(thread().roots.items.length).toBe(0);
    expect(store.visibleDelta('post-1')).toBe(-1);
  });

  it('keeps a root with surviving replies as a tombstone', async () => {
    api.getRoots.and.returnValue(
      of({ items: [commentDto({ id: 'c1', replyCount: 2 })], nextCursor: null })
    );
    store.ensureRoots('post-1');
    api.remove.and.returnValue(of(void 0));

    await store.removeComment('post-1', thread().roots.items[0]);

    const removed = thread().roots.items[0];
    expect(removed.isRemoved).toBeTrue();
    expect(removed.text).toBe('');
    expect(removed.authorName).toBe('');
    expect(removed.replyCount).toBe(2);
    expect(store.visibleDelta('post-1')).toBe(-1);
  });

  it('keeps a removed reply as a tombstone inside its parent page', async () => {
    api.getRoots.and.returnValue(
      of({ items: [commentDto({ id: 'c1', replyCount: 1 })], nextCursor: null })
    );
    store.ensureRoots('post-1');
    api.getReplies.and.returnValue(
      of({
        items: [commentDto({ id: 'r1', parentId: 'c1', replyCount: 1 })],
        nextCursor: null,
      })
    );
    store.loadReplies('post-1', thread().roots.items[0]);
    api.remove.and.returnValue(of(void 0));

    await store.removeComment('post-1', store.repliesOf('post-1', 'c1')[0]);

    const removed = store.repliesOf('post-1', 'c1')[0];
    expect(removed.isRemoved).toBeTrue();
    // The parent's replyCount counts tombstones: it stays.
    expect(thread().roots.items[0].replyCount).toBe(1);
  });

  it('drops a leaf reply and decrements the parent replyCount', async () => {
    api.getRoots.and.returnValue(
      of({ items: [commentDto({ id: 'c1', replyCount: 1 })], nextCursor: null })
    );
    store.ensureRoots('post-1');
    api.getReplies.and.returnValue(
      of({ items: [commentDto({ id: 'r1', parentId: 'c1' })], nextCursor: null })
    );
    store.loadReplies('post-1', thread().roots.items[0]);
    api.remove.and.returnValue(of(void 0));

    await store.removeComment('post-1', store.repliesOf('post-1', 'c1')[0]);

    expect(store.repliesOf('post-1', 'c1').length).toBe(0);
    expect(thread().roots.items[0].replyCount).toBe(0);
  });

  it('keeps the optimistic removal when the comment was already gone (404)', async () => {
    api.getRoots.and.returnValue(of({ items: [commentDto({ id: 'c1' })], nextCursor: null }));
    store.ensureRoots('post-1');
    api.remove.and.returnValue(
      throwError(() => ({ status: 404, code: 'COMMENT_NOT_FOUND', handled: false }))
    );

    await store.removeComment('post-1', thread().roots.items[0]);

    expect(thread().roots.items.length).toBe(0);
  });

  it('rolls the removal back and rethrows on a real failure', async () => {
    api.getRoots.and.returnValue(of({ items: [commentDto({ id: 'c1' })], nextCursor: null }));
    store.ensureRoots('post-1');
    api.remove.and.returnValue(
      throwError(() => ({ status: 503, handled: false }))
    );

    await expectAsync(
      store.removeComment('post-1', thread().roots.items[0])
    ).toBeRejected();

    expect(thread().roots.items.map((c) => c.id)).toEqual(['c1']);
    expect(store.visibleDelta('post-1')).toBe(0);
  });

  it('lets the replies affordance retry after a failed load', () => {
    api.getRoots.and.returnValue(
      of({ items: [commentDto({ id: 'c1', replyCount: 2 })], nextCursor: null })
    );
    store.ensureRoots('post-1');

    api.getReplies.and.returnValue(
      throwError(() => ({ status: 503, handled: false }))
    );
    store.loadReplies('post-1', thread().roots.items[0]);

    // The level never fakes success: the affordance stays and re-fires it.
    expect(thread().replies['c1'].loaded).toBeFalse();
    expect(thread().replies['c1'].loading).toBeFalse();

    api.getReplies.and.returnValue(
      of({
        items: [commentDto({ id: 'r1', parentId: 'c1' })],
        nextCursor: null,
      })
    );
    store.loadReplies('post-1', thread().roots.items[0]);

    expect(store.repliesOf('post-1', 'c1').map((c) => c.id)).toEqual(['r1']);
    expect(thread().replies['c1'].loaded).toBeTrue();
  });

  it('caches threads per post and clears them on reset', () => {
    api.getRoots.and.callFake((postId: string) =>
      of({ items: [commentDto({ id: `c-${postId}` })], nextCursor: null })
    );
    store.ensureRoots('post-1');
    store.ensureRoots('post-2');
    expect(store.thread('post-1')?.roots.items[0].id).toBe('c-post-1');
    expect(store.thread('post-2')?.roots.items[0].id).toBe('c-post-2');

    store.reset();
    expect(store.thread('post-1')).toBeUndefined();
    expect(store.visibleDelta('post-1')).toBe(0);
  });
});
