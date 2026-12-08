import { Observable, Subscription, finalize, of } from 'rxjs';
import { Signal, computed, inject, signal } from '@angular/core';
import { AppError } from '@core/models/app-error.model';
import { LoggerService } from '@core/services/logger.service';
import { createPaginatedListState } from '@core/state/paginated-list.state';
import { loadPaginatedPage } from '@core/utils/paginated-list-loader.utils';
import { toAppError } from '@core/utils/app-error.utils';
import { FeedService } from '@features/home/services/feed.service';
import { toPostView } from '@features/posts/adapters/post-view.adapter';
import { PaginatedLikedPostsResponseDto } from '@features/posts/models/likes.dto';
import {
  PaginatedPostsResponseDto,
  PostResponseDto,
} from '@features/posts/models/post.dto';
import { PaginatedSavedPostsResponseDto } from '@features/posts/models/saves.dto';
import { Post, PostAuthor } from '@features/posts/models/post-view.model';
import { applyPostOverrides } from '@features/posts/utils/post-overrides.util';
import { ProfileMediaItem } from '../models/profile-media-item.model';
import { projectProfilePosts } from '../utils/profile-post-projection';
import { toProfileMedia } from '../utils/profile-view.utils';

/**
 * The Posts List module: one deep interface for every paginated list of Posts
 * on a profile — the Profile Posts (`UserPosts` endpoint) and the Viewer's
 * private LikedPosts and SavedPosts. It accumulates pages behind an opaque
 * cursor, applies the 422 reset-and-retry policy, projects every item through
 * the session mutation log (`FeedService`: tombstones, caption patches,
 * engagement overlay, session-created Posts) and exposes projected `Post`
 * view models, so pages never touch DTOs, `PostOverrides` internals or the
 * projection themselves.
 */

export type PostsListSource =
  | 'profile-posts'
  | 'liked-posts'
  | 'saved-posts'
  | 'hashtag-posts';

export type PostsListConfig = {
  /**
   * Author used as the projection fallback when a response's embedded author
   * block is empty. Resolved per read: the own profile provides `AuthUser`,
   * a PublicProfile provides the loaded profile.
   */
  author?: () => PostAuthor | null;
  /** Name for a Post whose embedded author block is empty (default `You`). */
  fallbackName?: string;
} & (
  | {
      source: 'profile-posts';
      /**
       * Owner id resolved per call. The list no-ops while it is `null`, so
       * pages may wire it before the profile resolves.
       */
      getOwnerId: () => string | null;
      fetchPage: (
        ownerId: string,
        cursor?: string | null,
      ) => Observable<PaginatedPostsResponseDto>;
      /** Adds the Media Grid projection and the Lightbox state. */
      withMedia?: boolean;
    }
  | {
      source: 'liked-posts';
      fetchPage: (
        cursor?: string | null,
      ) => Observable<PaginatedLikedPostsResponseDto>;
    }
  | {
      source: 'saved-posts';
      fetchPage: (
        cursor?: string | null,
      ) => Observable<PaginatedSavedPostsResponseDto>;
    }
  | {
      source: 'hashtag-posts';
      fetchPage: (
        cursor?: string | null,
      ) => Observable<PaginatedPostsResponseDto>;
    }
);

export interface PostsList {
  /** Projected view models: tombstones, caption patches and engagement applied. */
  readonly posts: Signal<Post[]>;
  readonly isLoading: Signal<boolean>;
  /** True once any load attempt has settled, success or failure. */
  readonly loaded: Signal<boolean>;
  readonly hasMore: Signal<boolean>;
  readonly notFound: Signal<boolean>;
  /** The server `total` when the response carries one, else the loaded length. */
  readonly postsCount: Signal<string>;
  readonly error: Signal<AppError | null>;
  loadFirst(): void;
  /**
   * Refreshes the first page in place (stale-while-revalidate): keeps the
   * current items visible until the response replaces them, without a loader.
   * Falls back to a full load on the initial load or an owner switch.
   */
  refresh(): void;
  loadMore(onSettled?: () => void): void;
  destroy(): void;
}

export interface MediaPostsList extends PostsList {
  /** Grid entries with a unique key per post+position for `@for` tracking. */
  readonly mediaItems: Signal<ProfileMediaItem[]>;
  /** Same order as `mediaItems`, for the fullscreen lightbox. */
  readonly mediaUrls: Signal<string[]>;
  readonly viewerOpen: Signal<boolean>;
  readonly viewerIndex: Signal<number>;
  openViewer(index: number): void;
  closeViewer(): void;
}

export type ProfilePostsListFor<C extends PostsListConfig> = C extends {
  withMedia: true;
}
  ? MediaPostsList
  : PostsList;

interface NormalizedConfig {
  source: PostsListSource;
  logContext: string;
  scoped: boolean;
  getScopeKey: (() => string | null) | null;
  fetch: (
    ownerId: string,
    cursor?: string | null,
  ) => Observable<PaginatedPostsResponseDto>;
  withMedia: boolean;
  author: () => PostAuthor | null;
  fallbackName?: string;
}

/**
 * Liked, Saved and Hashtag sources are structurally `PostResponseDto` pages
 * (the app omits `includeTotal`, so their `total` is simply absent) and have
 * no owner scope: the endpoints are either private to the Viewer or keyed by
 * the route's tag.
 */
function normalizeConfig(config: PostsListConfig): NormalizedConfig {
  if (config.source === 'profile-posts') {
    return {
      source: config.source,
      logContext: 'profile posts',
      scoped: true,
      getScopeKey: config.getOwnerId,
      fetch: (ownerId, cursor) => config.fetchPage(ownerId, cursor),
      withMedia: config.withMedia ?? false,
      author: config.author ?? (() => null),
      fallbackName: config.fallbackName,
    };
  }
  return {
    source: config.source,
    logContext: config.source === 'liked-posts'
      ? 'liked posts'
      : config.source === 'saved-posts'
        ? 'saved posts'
        : 'hashtag posts',
    scoped: false,
    getScopeKey: null,
    fetch: (_ownerId, cursor) => config.fetchPage(cursor),
    withMedia: false,
    author: config.author ?? (() => null),
    fallbackName: config.fallbackName,
  };
}

/** Retry bookkeeping key for the owner-less sources. */
const UNSCOPED_RETRY_KEY = '';

/**
 * Creates one Posts List. Call from an injection context (a field
 * initializer); it injects `LoggerService` and `FeedService` itself.
 */
export function createProfilePostsList<const C extends PostsListConfig>(
  config: C,
): ProfilePostsListFor<C> {
  const logger = inject(LoggerService);
  const feed = inject(FeedService);
  const norm = normalizeConfig(config);

  const state = createPaginatedListState<PostResponseDto>();
  const totalPosts = signal<number | undefined>(undefined);
  /** True once any load attempt has settled, success or failure. */
  const loaded = signal(false);

  let sub: Subscription | undefined;
  let scopeOwnerId: string | null = null;
  let retriedKey: string | null = null;

  const isLoading = state.loading.asReadonly();
  const isLoaded = loaded.asReadonly();
  const hasMore = state.hasMore.asReadonly();
  const error = state.error.asReadonly();
  const notFound = computed(() => state.error()?.status === 404);
  const postsCount = computed(() => {
    const total = totalPosts();
    // The header count is the server total; the loaded length only backstops
    // sources whose responses carry no `total`.
    return total !== undefined ? String(total) : String(state.items().length);
  });

  /** Projected view models with the session mutation log applied. */
  const posts = computed<Post[]>(() => {
    const author = norm.author();
    const overrides = feed.overrides();
    if (norm.source === 'profile-posts') {
      return projectProfilePosts({
        dtos: state.items(),
        author,
        authorId: norm.getScopeKey?.() ?? null,
        createdPosts: feed.createdPosts(),
        overrides,
      });
    }
    const projected = state.items()
      .map((dto) =>
        applyPostOverrides(
          toPostView(dto, { author, fallbackName: norm.fallbackName }),
          overrides
        )
      )
      .filter((post): post is Post => post !== null);
    // LikedPosts and SavedPosts only return posts the Viewer currently has
    // liked/saved: an item toggled off here is hidden at once (rolled back on
    // failure) and reappears if toggled on again elsewhere, since the overlay
    // is shared for the session.
    if (norm.source === 'liked-posts') {
      return projected.filter((post) => post.hasLiked !== false);
    }
    return norm.source === 'saved-posts'
      ? projected.filter((post) => post.postSaved !== false)
      : projected;
  });

  /** Media Grid projection, tombstone-filtered, only read with `withMedia`. */
  const media = computed(() => {
    const removed = feed.overrides().removedIds;
    return toProfileMedia(state.items().filter((dto) => !removed.has(dto.id)));
  });

  function loadPage(reset: boolean, soft = false): Observable<void> {
    if (reset && !soft) {
      // Avoid a stale total across owner switches or reloads: it is only
      // re-set when the backend returns a number.
      totalPosts.set(undefined);
    }
    const page = norm.scoped
      ? scopedPage(reset, soft)
      : unscopedPage(reset, soft);
    // Any settled attempt (success, failure or unsubscribe) marks the list
    // as loaded, so consumers can stop treating it as "never fetched".
    return page.pipe(finalize(() => loaded.set(true)));
  }

  function scopedPage(reset: boolean, soft = false): Observable<void> {
    const ownerId = norm.getScopeKey?.() ?? null;
    if (!ownerId) {
      return of(void 0);
    }
    return loadPaginatedPage({
      reset,
      soft,
      scopeKey: ownerId,
      currentScopeKey: {
        get: () => scopeOwnerId,
        set: (key) => (scopeOwnerId = key),
      },
      state,
      fetch: (cursor) => norm.fetch(ownerId, cursor),
      mapItems: (items) => items,
      onTotal: (total) => totalPosts.set(total),
      logContext: norm.logContext,
      logger,
    });
  }

  function unscopedPage(reset: boolean, soft = false): Observable<void> {
    return loadPaginatedPage({
      reset,
      soft,
      state,
      fetch: (cursor) => norm.fetch('', cursor),
      mapItems: (items) => items,
      onTotal: (total) => totalPosts.set(total),
      logContext: norm.logContext,
      logger,
    });
  }

  function loadFirstPage(resetRetry: boolean): void {
    if (norm.scoped && !norm.getScopeKey?.()) {
      return;
    }
    if (resetRetry) {
      retriedKey = null;
    }
    sub?.unsubscribe();
    sub = loadPage(true).subscribe({ error: handleError });
  }

  function loadFirst(): void {
    loadFirstPage(true);
  }

  function refresh(): void {
    if (state.loading()) {
      return;
    }
    if (norm.scoped) {
      const ownerId = norm.getScopeKey?.() ?? null;
      // Nothing to keep visible on the first load or after an owner switch.
      if (!ownerId || scopeOwnerId !== ownerId || state.items().length === 0) {
        loadFirst();
        return;
      }
    } else if (state.items().length === 0) {
      loadFirst();
      return;
    }
    retriedKey = null;
    sub?.unsubscribe();
    sub = loadPage(true, true).subscribe({ error: handleError });
  }

  function loadMore(onSettled?: () => void): void {
    if (norm.scoped && !norm.getScopeKey?.()) {
      onSettled?.();
      return;
    }
    const cursor = state.cursor();
    if (!cursor || state.loading()) {
      onSettled?.();
      return;
    }
    sub?.unsubscribe();
    sub = loadPage(false).subscribe({
      complete: onSettled,
      error: (err: unknown) => {
        onSettled?.();
        handleError(err);
      },
    });
  }

  function handleError(error: unknown): void {
    const appError = toAppError(error);
    const key = norm.getScopeKey?.() ?? UNSCOPED_RETRY_KEY;
    if (appError.status === 422 && retriedKey !== key) {
      retriedKey = key;
      loadFirstPage(false);
    }
  }

  function destroy(): void {
    sub?.unsubscribe();
  }

  const base: PostsList = {
    posts,
    isLoading,
    loaded: isLoaded,
    hasMore,
    notFound,
    postsCount,
    error,
    loadFirst,
    refresh,
    loadMore,
    destroy,
  };

  if (!norm.withMedia) {
    return base as ProfilePostsListFor<C>;
  }

  const mediaItems = computed(() => media().items);
  const mediaUrls = computed(() => media().urls);
  const viewerOpen = signal(false);
  const viewerIndex = signal(0);

  function openViewer(index: number): void {
    if (mediaUrls().length === 0) return;
    viewerIndex.set(index);
    viewerOpen.set(true);
  }

  function closeViewer(): void {
    viewerOpen.set(false);
  }

  return {
    ...base,
    mediaItems,
    mediaUrls,
    viewerOpen,
    viewerIndex,
    openViewer,
    closeViewer,
  } as ProfilePostsListFor<C>;
}
