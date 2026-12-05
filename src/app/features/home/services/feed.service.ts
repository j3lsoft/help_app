import { Injectable, computed, inject, signal } from '@angular/core';
import {
  EMPTY,
  Observable,
  catchError,
  finalize,
  map,
  tap,
  throwError,
} from 'rxjs';
import { toAppError } from '@core/utils/app-error.utils';
import { MentionView } from '@shared/models/mention.model';
import { Post } from '@features/posts/models/post-view.model';
import {
  CreatedPostEntry,
  PostOverrides,
  RemovedPostEntry,
  applyPostOverrides,
} from '@features/posts/utils/post-overrides.util';
import { EngagementStore } from '@features/posts/services/engagement.store';
import { toPostView } from '@features/posts/adapters/post-view.adapter';
import { registerSessionScoped } from '@core/services/session/session-scoped';
import { FeedApiService } from './feed-api.service';

const FEED_PAGE_SIZE = 20;

/**
 * Home Feed state. The list is server-driven (`GET /api/v1/feed`, cursor
 * pagination) and every entry is projected through the session-local mutation
 * log (tombstones, caption patches and created posts) plus the shared
 * like/save engagement store, so a delete/edit/like anywhere is visible
 * everywhere immediately.
 *
 * Posts created this session are merged on top of the server pages until the
 * next refresh brings them in from the API; duplicates are collapsed by id.
 */
@Injectable({
  providedIn: 'root',
})
export class FeedService {
  private readonly api = inject(FeedApiService);
  private readonly engagement = inject(EngagementStore);

  constructor() {
    // The mutation log (and the engagement it cascades to) dies with the
    // Viewer's session; see `SESSION_SCOPED_STORES`.
    registerSessionScoped(this);
  }

  private readonly _serverPosts = signal<readonly Post[]>([]);
  private readonly _nextCursor = signal<string | null>(null);
  private readonly _loadingMore = signal(false);
  private readonly _refreshing = signal(false);
  /** Id of the last post of the first page: the home feed anchors its
   *  suggestion strip right after it, so later pages never push it away. */
  private readonly _firstPageEndId = signal<string | null>(null);
  /** A stale cursor gets exactly one transparent retry per feed generation. */
  private invalidCursorRetried = false;

  private readonly _removed = signal<ReadonlyMap<string, RemovedPostEntry>>(
    new Map()
  );
  private readonly _contentPatches = signal<ReadonlyMap<string, string>>(
    new Map()
  );
  private readonly _mentionPatches = signal<
    ReadonlyMap<string, readonly MentionView[]>
  >(new Map());
  private readonly _createdPosts = signal<readonly CreatedPostEntry[]>([]);

  /** A page fetch is in flight: the infinite scroll spinner is showing. */
  readonly loadingMore = this._loadingMore.asReadonly();
  /** A first-page fetch is in flight: the pull-to-refresh spinner is showing. */
  readonly refreshing = this._refreshing.asReadonly();
  /** Whether the cursor points to a further page. */
  readonly hasMore = computed(() => this._nextCursor() !== null);

  /** Id of the last post delivered by the first page of the current feed
   *  generation (`null` before the first page lands or when it is empty). */
  readonly firstPageEndId = this._firstPageEndId.asReadonly();

  /** Posts created this session, newest first, tagged with their author. */
  readonly createdPosts = this._createdPosts.asReadonly();

  /** Mutations every list applies on top of its own server data. */
  readonly overrides = computed<PostOverrides>(() => ({
    removedIds: new Set(this._removed().keys()),
    contentPatches: this._contentPatches(),
    mentionPatches: this._mentionPatches(),
    engagement: this.engagement.engagement(),
  }));

  /** Session-created posts first, then the server pages, newest first. */
  readonly posts = computed<Post[]>(() => {
    const overrides = this.overrides();
    const seen = new Set<string>();
    const projected: Post[] = [];

    for (const entry of this._createdPosts()) {
      if (overrides.removedIds.has(entry.post.id) || seen.has(entry.post.id)) {
        continue;
      }
      seen.add(entry.post.id);
      projected.push(applyPostOverrides(entry.post, overrides) as Post);
    }

    for (const post of this._serverPosts()) {
      if (seen.has(post.id)) {
        continue;
      }
      const next = applyPostOverrides(post, overrides);
      if (next) {
        seen.add(post.id);
        projected.push(next);
      }
    }

    return projected;
  });

  /** Replaces the list with a fresh first page. */
  refresh(): Observable<void> {
    if (this._refreshing()) {
      return EMPTY;
    }
    this._refreshing.set(true);

    return this.api.getFeed({ limit: FEED_PAGE_SIZE }).pipe(
      tap((page) => {
        this._serverPosts.set(
          page.items.map((item) => toPostView(item, { author: null, fallbackName: '' }))
        );
        this._nextCursor.set(page.nextCursor);
        const lastItem = page.items[page.items.length - 1];
        this._firstPageEndId.set(lastItem ? lastItem.id : null);
        this.invalidCursorRetried = false;
      }),
      map(() => void 0),
      finalize(() => this._refreshing.set(false))
    );
  }

  /** Appends the next page behind the current cursor. */
  loadMore(): Observable<void> {
    const cursor = this._nextCursor();
    if (!cursor || this._loadingMore() || this._refreshing()) {
      return EMPTY;
    }
    this._loadingMore.set(true);

    return this.api.getFeed({ limit: FEED_PAGE_SIZE, cursor }).pipe(
      tap((page) => {
        this._serverPosts.update((posts) => [
          ...posts,
          ...page.items.map((item) =>
            toPostView(item, { author: null, fallbackName: '' })
          ),
        ]);
        this._nextCursor.set(page.nextCursor);
      }),
      map(() => void 0),
      catchError((error: unknown) => {
        const appError = toAppError(error);
        if (
          appError.status === 422 &&
          appError.code === 'INVALID_CURSOR' &&
          !this.invalidCursorRetried
        ) {
          this.invalidCursorRetried = true;
          return this.refresh();
        }
        return throwError(() => appError);
      }),
      finalize(() => this._loadingMore.set(false))
    );
  }

  prependPost(post: Post, authorId?: string): void {
    if (authorId) {
      this._createdPosts.update((entries) => [
        { post, authorId },
        ...entries,
      ]);
      return;
    }
    this._serverPosts.update((posts) => [post, ...posts]);
  }

  updatePostContent(
    postId: string,
    content: string,
    mentions: readonly MentionView[] = []
  ): void {
    this._contentPatches.update((patches) =>
      new Map(patches).set(postId, content)
    );
    this._mentionPatches.update((patches) =>
      new Map(patches).set(postId, mentions)
    );
  }

  removePost(postId: string): void {
    const posts = this._serverPosts();
    const index = posts.findIndex((p) => p.id === postId);
    const found = index >= 0 ? (posts[index] as Post) : null;
    if (index >= 0) {
      this._serverPosts.update((current) =>
        current.filter((p) => p.id !== postId)
      );
    }
    this._removed.update((removed) =>
      new Map(removed).set(postId, { post: found, index })
    );
  }

  /** Reverses an optimistic `removePost` (failed delete rollback). */
  restorePost(postId: string): void {
    const entry = this._removed().get(postId);
    this._removed.update((removed) => {
      if (!removed.has(postId)) {
        return removed;
      }
      const next = new Map(removed);
      next.delete(postId);
      return next;
    });
    if (entry?.post) {
      this._serverPosts.update((posts) => {
        if (posts.some((p) => p.id === postId)) {
          return posts;
        }
        const next = [...posts];
        const at = entry.index >= 0 ? Math.min(entry.index, next.length) : 0;
        next.splice(at, 0, entry.post as Post);
        return next;
      });
    }
  }

  /** Clears every session-local mutation and the fetched pages (e.g. on logout). */
  reset(): void {
    this._serverPosts.set([]);
    this._nextCursor.set(null);
    this._firstPageEndId.set(null);
    this.invalidCursorRetried = false;
    this._removed.set(new Map());
    this._contentPatches.set(new Map());
    this._mentionPatches.set(new Map());
    this.engagement.reset();
    this._createdPosts.set([]);
  }
}
