import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { AppError } from '@core/models/app-error.model';
import { LoggerService } from '@core/services/logger.service';
import { FeedService } from '@features/home/services/feed.service';
import { CreatedPostEntry, EMPTY_POST_OVERRIDES, PostOverrides } from '@features/posts/utils/post-overrides.util';
import { Post } from '@features/posts/models/post-view.model';
import { PaginatedLikedPostsResponseDto } from '@features/posts/models/likes.dto';
import { PaginatedSavedPostsResponseDto } from '@features/posts/models/saves.dto';
import {
  PaginatedPostsResponseDto,
  PostResponseDto,
} from '@features/posts/models/post.dto';
import {
  createProfilePostsList,
  MediaPostsList,
  PostsList,
} from './create-profile-posts-list';

function makePost(id: string, overrides: Partial<PostResponseDto> = {}): PostResponseDto {
  return {
    id,
    authorId: 'u1',
    content: 'hi',
    media: [],
    author: { id: 'author-1', username: 'author', displayName: 'Author', avatarUrl: null },
    hashtags: [],
    mentions: [],
    status: 'published',
    createdAt: '2026-08-25T00:00:00Z',
    updatedAt: '2026-08-25T00:00:00Z',
    likeCount: 7,
    commentCount: 0,
    hasLiked: false,
    hasSaved: false,
    ...overrides,
  };
}

function withMedia(id: string, url: string, position: number): PostResponseDto {
  return makePost(id, {
    media: [
      { id: `${id}-m`, mediaFileId: `file-${id}`, position, publicUrl: url, mimeType: 'image/jpeg' },
    ],
  });
}

function page(ids: string[], nextCursor: string | null, total?: number): PaginatedPostsResponseDto {
  return { items: ids.map((id) => makePost(id)), nextCursor, ...(total !== undefined ? { total } : {}) };
}

describe('createProfilePostsList', () => {
  let loggerSpy: jasmine.SpyObj<LoggerService>;
  let fetchSpy: jasmine.Spy;
  let ownerId: string | null;
  let createdPosts: ReturnType<typeof signal<readonly CreatedPostEntry[]>>;
  let overrides: ReturnType<typeof signal<PostOverrides>>;
  let feedStub: FeedService;

  beforeEach(() => {
    loggerSpy = jasmine.createSpyObj('LoggerService', ['error', 'debug', 'info', 'warn']);
    fetchSpy = jasmine.createSpy('fetchPage');
    ownerId = 'u1';
    createdPosts = signal<readonly CreatedPostEntry[]>([]);
    overrides = signal<PostOverrides>(EMPTY_POST_OVERRIDES);
    // Reactive stubs: the projection computeds track these like the real
    // FeedService's signals.
    feedStub = {
      createdPosts: () => createdPosts(),
      overrides: () => overrides(),
    } as unknown as FeedService;

    TestBed.configureTestingModule({
      providers: [
        { provide: LoggerService, useValue: loggerSpy },
        { provide: FeedService, useValue: feedStub },
      ],
    });
  });

  function createOwnPosts(): MediaPostsList {
    return TestBed.runInInjectionContext(() =>
      createProfilePostsList({
        source: 'profile-posts',
        getOwnerId: () => 'u1',
        author: () => null,
        withMedia: true,
        fetchPage: fetchSpy,
      }),
    ) as MediaPostsList;
  }

  describe('profile-posts source', () => {
    it('loads the first page, exposes the projected posts and the server total', () => {
      fetchSpy.and.returnValue(
        of({
          items: [withMedia('p1', 'https://cdn.example.com/p1.jpg', 0)],
          nextCursor: 'page-2',
          total: 5,
        }),
      );
      const list = createOwnPosts();

      list.loadFirst();

      expect(list.posts().length).toBe(1);
      expect(list.posts()[0].id).toBe('p1');
      expect(list.posts()[0].postImages).toEqual(['https://cdn.example.com/p1.jpg']);
      expect(list.postsCount()).toBe('5');
      expect(list.hasMore()).toBeTrue();
      expect(list.notFound()).toBeFalse();
      expect(fetchSpy).toHaveBeenCalledWith('u1', undefined);
    });

    it('appends the next page on loadMore and stops when exhausted', () => {
      fetchSpy.and.callFake((_userId: string, cursor?: string | null) =>
        cursor ? of(page(['p2'], null, 5)) : of(page(['p1'], 'cursor-2', 5)),
      );
      const list = createOwnPosts();

      list.loadFirst();
      list.loadMore();

      expect(list.posts().map((p) => p.id)).toEqual(['p1', 'p2']);
      expect(list.hasMore()).toBeFalse();

      list.loadMore();
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('resets and retries once when a page fails with 422', () => {
      let calls = 0;
      fetchSpy.and.callFake(() => {
        calls += 1;
        return calls === 1
          ? throwError(() => ({ status: 422, handled: false } as AppError))
          : of(page(['p1'], null));
      });
      const list = createOwnPosts();

      list.loadFirst();

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(list.posts().map((p) => p.id)).toEqual(['p1']);
    });

    it('does not retry a second consecutive 422', () => {
      fetchSpy.and.returnValue(
        throwError(() => ({ status: 422, handled: false } as AppError)),
      );
      const list = createOwnPosts();

      list.loadFirst();

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(list.posts().length).toBe(0);
    });

    it('does not retry other failures', () => {
      fetchSpy.and.returnValue(
        throwError(() => ({ status: 500, handled: false } as AppError)),
      );
      const list = createOwnPosts();

      list.loadFirst();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(list.posts().length).toBe(0);
      expect(list.error()?.status).toBe(500);
    });

    it('surfaces a 404 as not found', () => {
      fetchSpy.and.returnValue(
        throwError(() => ({ status: 404, handled: false } as AppError)),
      );
      const list = createOwnPosts();

      list.loadFirst();

      expect(list.posts().length).toBe(0);
      expect(list.notFound()).toBeTrue();
    });

    it('resets the list when the owner changes', () => {
      fetchSpy.and.returnValue(of(page(['p1'], null, 1)));
      const list = TestBed.runInInjectionContext(() =>
        createProfilePostsList({
          source: 'profile-posts',
          getOwnerId: () => ownerId,
          fetchPage: fetchSpy,
        }),
      ) as PostsList;

      list.loadFirst();
      ownerId = 'u2';
      list.loadFirst();

      expect(list.posts().map((p) => p.id)).toEqual(['p1']);
    });

    it('falls back to the loaded length when the response omits total', () => {
      fetchSpy.and.returnValue(of({ items: [makePost('p1')], nextCursor: null }));
      const list = createOwnPosts();

      list.loadFirst();

      expect(list.postsCount()).toBe('1');
    });

    it('does not leak the total across owners when the next response omits it', () => {
      fetchSpy.and.callFake((userId: string) =>
        userId === 'u1'
          ? of(page(['p1'], null, 5))
          : of({ items: [], nextCursor: null }),
      );
      const list = TestBed.runInInjectionContext(() =>
        createProfilePostsList({
          source: 'profile-posts',
          getOwnerId: () => ownerId,
          fetchPage: fetchSpy,
        }),
      ) as PostsList;

      list.loadFirst();
      expect(list.postsCount()).toBe('5');

      ownerId = 'u2';
      list.loadFirst();
      expect(list.postsCount()).toBe('0');
    });

    it('no-ops while the owner is unresolved', () => {
      fetchSpy.and.returnValue(of(page(['p1'], null)));
      const list = TestBed.runInInjectionContext(() =>
        createProfilePostsList({
          source: 'profile-posts',
          getOwnerId: () => null,
          fetchPage: fetchSpy,
        }),
      ) as PostsList;

      list.loadFirst();
      list.refresh();
      list.loadMore(() => {});

      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('delegates to a full load with the loading state on refresh when empty', () => {
      const subject = new Subject<PaginatedPostsResponseDto>();
      fetchSpy.and.returnValue(subject);
      const list = createOwnPosts();

      list.refresh();

      expect(list.isLoading()).toBeTrue();
      subject.next(page(['p1'], null));
      subject.complete();
      expect(list.posts().length).toBe(1);
      expect(list.isLoading()).toBeFalse();
    });

    it('keeps current items while refreshing and replaces them on success', () => {
      fetchSpy.and.returnValue(of(page(['p1'], null, 1)));
      const list = createOwnPosts();
      list.loadFirst();

      const refresh$ = new Subject<PaginatedPostsResponseDto>();
      fetchSpy.and.returnValue(refresh$);
      list.refresh();

      expect(list.posts().length).toBe(1);
      expect(list.posts()[0].aboutPost).toBe('hi');
      expect(list.isLoading()).toBeFalse();

      refresh$.next({ items: [makePost('p1', { content: 'edited' })], nextCursor: null, total: 1 });
      refresh$.complete();

      expect(list.posts().length).toBe(1);
      expect(list.posts()[0].aboutPost).toBe('edited');
      expect(list.isLoading()).toBeFalse();
    });

    it('ignores refresh while a load is in flight', () => {
      const subject = new Subject<PaginatedPostsResponseDto>();
      fetchSpy.and.returnValue(subject);
      const list = createOwnPosts();

      list.loadFirst();
      list.refresh();

      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('session mutation projection', () => {
    it('drops a tombstoned post and patches the caption from the mutation log', () => {
      fetchSpy.and.returnValue(of(page(['p1', 'p2'], null, 2)));
      const list = createOwnPosts();
      list.loadFirst();

      overrides.set({
        removedIds: new Set(['p1']),
        contentPatches: new Map([['p2', 'edited caption']]),
        engagement: new Map(),
      });

      expect(list.posts().map((p) => p.id)).toEqual(['p2']);
      expect(list.posts()[0].aboutPost).toBe('edited caption');
    });

    it('applies the engagement overlay to the projected posts', () => {
      fetchSpy.and.returnValue(of(page(['p1'], null)));
      const list = createOwnPosts();
      list.loadFirst();

      overrides.set({
        removedIds: new Set(),
        contentPatches: new Map(),
        engagement: new Map([['p1', { hasLiked: true, likeCount: 8 }]]),
      });

      expect(list.posts()[0].hasLiked).toBeTrue();
      expect(list.posts()[0].likeCount).toBe(8);
    });

    it('prepends the session-created Posts of the owner ahead of the server pages', () => {
      const fresh: Post = {
        id: 'new',
        userProfilePic: '',
        userName: 'Author',
        username: 'author',
        aboutPost: 'fresh',
        postImages: [],
        hasLiked: false,
      };
      createdPosts.set([{ post: fresh, authorId: 'u1' }]);
      fetchSpy.and.returnValue(of(page(['p1'], null)));
      const list = createOwnPosts();

      list.loadFirst();

      expect(list.posts().map((p) => p.id)).toEqual(['new', 'p1']);
    });
  });

  describe('liked-posts source', () => {
    function makeLiked(id: string): PaginatedLikedPostsResponseDto['items'][number] {
      return {
        ...makePost(id),
        likedAt: '2026-08-20T00:00:00Z',
        hasLiked: true,
      } as PaginatedLikedPostsResponseDto['items'][number];
    }

    function createLikes(): PostsList {
      return TestBed.runInInjectionContext(() =>
        createProfilePostsList({
          source: 'liked-posts',
          author: () => null,
          fetchPage: fetchSpy,
        }),
      ) as PostsList;
    }

    it('loads the first page and tracks the next cursor', () => {
      fetchSpy.and.returnValue(of({ items: [makeLiked('p1')], nextCursor: 'cursor-2' }));
      const list = createLikes();

      list.loadFirst();

      expect(list.posts().map((p) => p.id)).toEqual(['p1']);
      expect(list.hasMore()).toBeTrue();
      expect(list.isLoading()).toBeFalse();
    });

    it('keeps the current items visible until a refresh replaces them', () => {
      fetchSpy.and.returnValues(
        of({ items: [makeLiked('p1')], nextCursor: null }),
        of({ items: [makeLiked('p2')], nextCursor: null }),
      );
      const list = createLikes();

      list.loadFirst();
      list.refresh();

      expect(list.posts().map((p) => p.id)).toEqual(['p2']);
    });

    it('resets and retries once on 422 and never on other failures', () => {
      fetchSpy.and.returnValues(
        throwError(() => ({ status: 422, handled: false } as AppError)),
        of({ items: [makeLiked('p1')], nextCursor: null }),
      );
      const list = createLikes();

      list.loadFirst();

      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(list.posts().map((p) => p.id)).toEqual(['p1']);
    });

    it('hides an item the shared overlay marks as un-liked and shows it again on re-like', () => {
      fetchSpy.and.returnValue(of({ items: [makeLiked('p1')], nextCursor: null }));
      const list = createLikes();

      list.loadFirst();
      expect(list.posts().length).toBe(1);

      overrides.set({
        ...EMPTY_POST_OVERRIDES,
        engagement: new Map([['p1', { hasLiked: false }]]),
      });
      expect(list.posts().length).toBe(0);

      // A re-like from another surface updates the shared overlay, so the
      // item the page still holds reappears without a refresh.
      overrides.set({
        ...EMPTY_POST_OVERRIDES,
        engagement: new Map([['p1', { hasLiked: true }]]),
      });
      expect(list.posts().map((p) => p.id)).toEqual(['p1']);
    });
  });

  describe('saved-posts source', () => {
    function createSaves(): PostsList {
      return TestBed.runInInjectionContext(() =>
        createProfilePostsList({
          source: 'saved-posts',
          author: () => null,
          fetchPage: fetchSpy,
        }),
      ) as PostsList;
    }

    it('drops an item the Viewer un-saves from the list itself', () => {
      fetchSpy.and.returnValue(
        of({
          items: [makePost('p1', { hasSaved: true })] as PaginatedSavedPostsResponseDto['items'],
          nextCursor: null,
        }),
      );
      const list = createSaves();

      list.loadFirst();
      expect(list.posts().length).toBe(1);

      overrides.set({
        removedIds: new Set(),
        contentPatches: new Map(),
        engagement: new Map([['p1', { postSaved: false }]]),
      });

      expect(list.posts().length).toBe(0);
    });
  });

  describe('media and lightbox', () => {
    it('flattens every post media in post and position order', () => {
      const carousel = makePost('p1', {
        media: [
          { id: 'm1', mediaFileId: 'f1', position: 0, publicUrl: 'https://cdn.example.com/a.jpg', mimeType: 'image/jpeg' },
          { id: 'm2', mediaFileId: 'f2', position: 1, publicUrl: 'https://cdn.example.com/b.jpg', mimeType: 'image/jpeg' },
        ],
      });
      const single = withMedia('p2', 'https://cdn.example.com/c.jpg', 0);
      fetchSpy.and.returnValue(of({ items: [carousel, single], nextCursor: null }));
      const list = createOwnPosts();

      list.loadFirst();

      expect(list.mediaUrls()).toEqual([
        'https://cdn.example.com/a.jpg',
        'https://cdn.example.com/b.jpg',
        'https://cdn.example.com/c.jpg',
      ]);
      expect(list.mediaItems().map((item) => item.key)).toEqual(['p1#0', 'p1#1', 'p2#0']);
    });

    it('keeps tombstoned posts out of the media grid', () => {
      fetchSpy.and.returnValue(
        of({ items: [withMedia('p1', 'https://cdn.example.com/a.jpg', 0)], nextCursor: null }),
      );
      const list = createOwnPosts();
      list.loadFirst();

      overrides.set({ ...EMPTY_POST_OVERRIDES, removedIds: new Set(['p1']) });

      expect(list.mediaItems().length).toBe(0);
    });

    it('opens the lightbox at the tapped index and closes it', () => {
      fetchSpy.and.returnValue(
        of({
          items: [withMedia('p1', 'https://cdn.example.com/a.jpg', 0), withMedia('p2', 'https://cdn.example.com/b.jpg', 0)],
          nextCursor: null,
        }),
      );
      const list = createOwnPosts();
      list.loadFirst();

      expect(list.viewerOpen()).toBeFalse();
      list.openViewer(1);
      expect(list.viewerOpen()).toBeTrue();
      expect(list.viewerIndex()).toBe(1);

      list.closeViewer();
      expect(list.viewerOpen()).toBeFalse();
    });

    it('ignores openViewer when there is no media', () => {
      fetchSpy.and.returnValue(of(page(['p1'], null)));
      const list = createOwnPosts();
      list.loadFirst();

      list.openViewer(0);

      expect(list.viewerOpen()).toBeFalse();
    });
  });

  describe('hashtag-posts source', () => {
    function createHashtag(): PostsList {
      return TestBed.runInInjectionContext(() =>
        createProfilePostsList({
          source: 'hashtag-posts',
          fallbackName: 'Unknown author',
          fetchPage: fetchSpy,
        }),
      ) as PostsList;
    }

    it('loads behind the cursor and projects the configured fallback name', () => {
      fetchSpy.and.returnValue(
        of({
          items: [
            makePost('p1', {
              author: { id: 'a1', username: '', displayName: '', avatarUrl: null },
            }),
          ],
          nextCursor: null,
        }),
      );
      const list = createHashtag();

      list.loadFirst();

      expect(list.posts().length).toBe(1);
      expect(list.posts()[0].userName).toBe('Unknown author');
      expect(list.loaded()).toBeTrue();
    });

    it('marks the list as loaded even when the attempt fails', () => {
      fetchSpy.and.returnValue(
        throwError(() => ({ status: 400, handled: false } as AppError))
      );
      const list = createHashtag();

      list.refresh();

      expect(list.loaded()).toBeTrue();
      expect(list.error()?.status).toBe(400);
    });
  });
});
