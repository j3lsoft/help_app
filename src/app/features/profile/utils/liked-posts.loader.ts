import { Signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { LoggerService } from '@core/services/logger.service';
import { createPaginatedListState } from '@core/state/paginated-list.state';
import { loadPaginatedPage } from '@core/utils/paginated-list-loader.utils';
import { toAppError } from '@core/utils/app-error.utils';
import {
  LikedPostResponseDto,
  PaginatedLikedPostsResponseDto,
} from '@features/posts/models/likes.dto';

/** Dependencies required by the liked posts loader. */
interface LikedPostsLoaderDeps {
  /** Fetches one page of the Viewer's liked posts; `cursor` is null for the first page. */
  fetchPage: (cursor?: string | null) => Observable<PaginatedLikedPostsResponseDto>;
  logger: LoggerService;
}

interface LikedPostsLoader {
  /** Raw liked posts, most recently liked first, accumulated across pages. */
  readonly posts: Signal<LikedPostResponseDto[]>;
  readonly isLoading: Signal<boolean>;
  readonly hasMore: Signal<boolean>;
  loadFirst(): void;
  /** Refreshes the first page in place (stale-while-revalidate). */
  refresh(): void;
  loadMore(onSettled?: () => void): void;
  destroy(): void;
}

/**
 * Shared paginated state for the Viewer's liked posts (Likes tab of the own
 * profile). Accumulates pages via an opaque cursor and applies the 422
 * reset-and-retry policy on any page load.
 */
export function createLikedPostsLoader({
  fetchPage,
  logger,
}: LikedPostsLoaderDeps): LikedPostsLoader {
  const state = createPaginatedListState<LikedPostResponseDto>();
  let sub: Subscription | undefined;
  let retried = false;

  const posts = state.items.asReadonly();
  const isLoading = state.loading.asReadonly();
  const hasMore = state.hasMore.asReadonly();

  function loadPage(reset: boolean, soft = false) {
    return loadPaginatedPage({
      reset,
      soft,
      state,
      fetch: (cursor) => fetchPage(cursor),
      mapItems: (items) => items,
      logContext: 'liked posts',
      logger,
    });
  }

  function loadFirst(): void {
    retried = false;
    sub?.unsubscribe();
    sub = loadPage(true).subscribe({
      error: (error: unknown) => handleError(error),
    });
  }

  function refresh(): void {
    if (state.loading()) {
      return;
    }
    if (posts().length === 0) {
      loadFirst();
      return;
    }
    retried = false;
    sub?.unsubscribe();
    sub = loadPage(true, true).subscribe({
      error: (error: unknown) => handleError(error),
    });
  }

  function loadMore(onSettled?: () => void): void {
    const cursor = state.cursor();
    if (!cursor || state.loading()) {
      onSettled?.();
      return;
    }
    sub?.unsubscribe();
    sub = loadPage(false).subscribe({
      complete: onSettled,
      error: (error: unknown) => {
        onSettled?.();
        handleError(error);
      },
    });
  }

  function handleError(error: unknown): void {
    const appError = toAppError(error);
    if (appError.status === 422 && !retried) {
      retried = true;
      loadFirst();
    }
  }

  function destroy(): void {
    sub?.unsubscribe();
  }

  return {
    posts,
    isLoading,
    hasMore,
    loadFirst,
    refresh,
    loadMore,
    destroy,
  };
}
