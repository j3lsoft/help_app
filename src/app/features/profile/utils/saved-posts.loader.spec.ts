import { Observable, of, throwError } from 'rxjs';
import { AppError } from '@core/models/app-error.model';
import { LoggerService } from '@core/services/logger.service';
import {
  PaginatedSavedPostsResponseDto,
  SavedPostResponseDto,
} from '@features/posts/models/saves.dto';
import { createSavedPostsLoader } from './saved-posts.loader';

function makeSaved(id: string): SavedPostResponseDto {
  return {
    id,
    authorId: 'u1',
    author: { id: 'author-1', username: 'author', displayName: 'Author', avatarUrl: null },
    content: 'hi',
    media: [],
    hashtags: [],
    status: 'published',
    createdAt: '2026-08-25T00:00:00Z',
    updatedAt: '2026-08-25T00:00:00Z',
    savedAt: '2026-08-20T00:00:00Z',
    likeCount: 7,
    hasLiked: false,
    hasSaved: true,
  };
}

function page(
  ids: string[],
  nextCursor: string | null,
): PaginatedSavedPostsResponseDto {
  return { items: ids.map(makeSaved), nextCursor };
}

describe('createSavedPostsLoader', () => {
  let loggerSpy: jasmine.SpyObj<LoggerService>;
  let fetchSpy: jasmine.Spy;
  let pages: Array<Observable<PaginatedSavedPostsResponseDto>>;
  let loader: ReturnType<typeof createSavedPostsLoader>;

  beforeEach(() => {
    loggerSpy = jasmine.createSpyObj('LoggerService', ['error']);
    pages = [];
    fetchSpy = jasmine.createSpy('fetchPage').and.callFake(
      () => pages.shift() ?? of({ items: [], nextCursor: null }),
    );
    loader = createSavedPostsLoader({
      fetchPage: fetchSpy as unknown as (cursor?: string | null) => Observable<PaginatedSavedPostsResponseDto>,
      logger: loggerSpy,
    });
  });

  it('loads the first page and tracks the next cursor', () => {
    pages = [of(page(['p1'], 'cursor-2'))];

    loader.loadFirst();

    expect(loader.posts().map((p) => p.id)).toEqual(['p1']);
    expect(loader.posts()[0].hasSaved).toBeTrue();
    expect(loader.hasMore()).toBeTrue();
    expect(loader.isLoading()).toBeFalse();
  });

  it('appends the next page using the cursor and stops when exhausted', () => {
    pages = [of(page(['p1'], 'cursor-2')), of(page(['p2'], null))];

    loader.loadFirst();
    loader.loadMore();

    expect(loader.posts().map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(loader.hasMore()).toBeFalse();

    const callsWithCursor = fetchSpy.calls
      .all()
      .map((call) => call.args[0])
      .filter(Boolean);
    expect(callsWithCursor).toEqual(['cursor-2']);

    loader.loadMore();
    expect(fetchSpy.calls.count()).toBe(2);
  });

  it('keeps the current items visible until a refresh replaces them', () => {
    pages = [of(page(['p1'], null))];

    loader.loadFirst();
    pages = [of(page(['p2'], null))];
    loader.refresh();

    expect(loader.posts().map((p) => p.id)).toEqual(['p2']);
  });

  it('retries the first page once when the cursor is rejected with 422', () => {
    pages = [
      throwError(() => ({ status: 422, handled: false } as AppError)),
      of(page(['p1'], null)),
    ];

    loader.loadFirst();

    expect(fetchSpy.calls.count()).toBe(2);
    expect(loader.posts().map((p) => p.id)).toEqual(['p1']);
  });

  it('does not retry other failures', () => {
    pages = [
      throwError(() => ({ status: 500, handled: false } as AppError)),
      of(page(['p1'], null)),
    ];

    loader.loadFirst();

    expect(fetchSpy.calls.count()).toBe(1);
    expect(loader.posts().length).toBe(0);
  });
});
