import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { LoggerService } from '@core/services/logger.service';
import { AppError } from '@core/models/app-error.model';
import { toAppError } from '@core/utils/app-error.utils';
import { toCommentView } from '../adapters/comment-view.adapter';
import { CommentView } from '../models/comment-view.model';
import { registerSessionScoped } from '@core/services/session/session-scoped';
import { CommentsApiService } from './comments-api.service';

/** One paginated level of the comments tree (keyset by `(createdAt, id)`). */
export interface CommentPage {
  items: CommentView[];
  /** Opaque cursor for the next page; `null` when the level is exhausted. */
  cursor: string | null;
  /** Whether the first page has been fetched at least once. */
  loaded: boolean;
  loading: boolean;
  /**
   * Whether the first-page fetch failed. The background preloader (the
   * teaser of the comments UI) reads it to stop retrying in a loop; the
   * "View N replies" affordance still retries manually.
   */
  failed: boolean;
}

/** Session state of one Post's comments. */
export interface CommentThreadState {
  /** Root comments, newest first. */
  roots: CommentPage;
  /** Direct replies per parent comment id, oldest first. */
  replies: Readonly<Record<string, CommentPage>>;
  creating: boolean;
  /**
   * Session drift against the Post's server `commentCount`: +1 per comment
   * created and −1 per comment removed (a tombstone is not a visible
   * comment). Applies on top of the count embedded in the read that opened
   * the Post.
   */
  visibleDelta: number;
  /** Failure of the roots load; rendered inline with a retry action. */
  loadError: AppError | null;
}

const EMPTY_PAGE: CommentPage = {
  items: [],
  cursor: null,
  loaded: false,
  loading: false,
  failed: false,
};

/**
 * Session-wide store of the comments of every Post the Viewer opened. One
 * thread per Post: roots load eagerly, replies load one level at a time
 * through each comment's `replyCount` affordance (the backend's lazy tree,
 * see the backend ADR 0028). Creates and deletes write through to the
 * endpoints and settle the projected tree with the authoritative answer;
 * a failed mutation rolls the tree back to the state before it.
 */
@Injectable({
  providedIn: 'root',
})
export class CommentsStore {
  private readonly api = inject(CommentsApiService);
  private readonly logger = inject(LoggerService);

  constructor() {
    // The comments cache dies with the Viewer's session; see
    // `SESSION_SCOPED_STORES`.
    registerSessionScoped(this);
  }

  private readonly _threads = signal<ReadonlyMap<string, CommentThreadState>>(
    new Map()
  );

  /** Composer draft per Post, kept for the whole session. */
  private readonly _drafts = signal<ReadonlyMap<string, string>>(new Map());

  /** Cached threads by Post id; a thread stays for the whole session. */
  readonly threads = this._threads.asReadonly();

  thread(postId: string): CommentThreadState | undefined {
    return this._threads().get(postId);
  }

  /** The Viewer's saved draft for a Post; empty when they never typed one. */
  draft(postId: string): string {
    return this._drafts().get(postId) ?? '';
  }

  setDraft(postId: string, value: string): void {
    this._drafts.update((drafts) => {
      const next = new Map(drafts);
      if (value) {
        next.set(postId, value);
      } else {
        next.delete(postId);
      }
      return next;
    });
  }

  /** Loaded replies of one comment; empty until the level is fetched. */
  repliesOf(postId: string, parentId: string): CommentView[] {
    return this.thread(postId)?.replies[parentId]?.items ?? [];
  }

  /** Session drift to apply on top of the Post's server `commentCount`. */
  visibleDelta(postId: string): number {
    return this.thread(postId)?.visibleDelta ?? 0;
  }

  /**
   * Kicks the roots load off once per Post. Safe to call on every render:
   * it only fetches when the thread has never loaded and has no failure.
   */
  ensureRoots(postId: string): void {
    const state = this.thread(postId);
    if (!state || (!state.roots.loaded && !state.roots.loading && !state.loadError)) {
      this.loadRoots(postId);
    }
  }

  loadRoots(postId: string): void {
    this.patchThread(postId, (state) => ({
      ...state,
      roots: { ...state.roots, loading: true },
      loadError: null,
    }));
    this.api.getRoots(postId).subscribe({
      next: (page) =>
        this.patchThread(postId, (state) => ({
          ...state,
          roots: {
            items: page.items.map(toCommentView),
            cursor: page.nextCursor,
            loaded: true,
            loading: false,
            failed: false,
          },
        })),
      error: (error: unknown) => {
        const appError = toAppError(error);
        this.logger.error('Failed to load comments', {
          context: 'CommentsStore',
          data: { postId, status: appError.status },
        });
        this.patchThread(postId, (state) => ({
          ...state,
          roots: { ...state.roots, loading: false, loaded: true },
          loadError: appError,
        }));
      },
    });
  }

  /** Fetches the next page of roots, appending it in server order. */
  loadMoreRoots(postId: string): void {
    const state = this.thread(postId);
    const cursor = state?.roots.cursor;
    if (!cursor || state.roots.loading) {
      return;
    }
    this.patchThread(postId, (current) => ({
      ...current,
      roots: { ...current.roots, loading: true },
    }));
    this.api.getRoots(postId, { cursor }).subscribe({
      next: (page) =>
        this.patchThread(postId, (current) => ({
          ...current,
          roots: {
            ...current.roots,
            items: [...current.roots.items, ...page.items.map(toCommentView)],
            cursor: page.nextCursor,
            loading: false,
          },
        })),
      error: (error: unknown) => this.failPageLoad(postId, error),
    });
  }

  /**
   * Fetches the first page of one comment's direct replies (oldest first).
   * Tombstones included: they are placeholders inside the conversation.
   * Bootstraps the thread state on demand: a cold thread view of a Post the
   * session never opened has no roots page, yet its replies must load.
   */
  loadReplies(postId: string, parent: CommentView): void {
    const page = this.thread(postId)?.replies[parent.id];
    if (page?.loading || page?.loaded) {
      return;
    }
    this.patchThread(postId, (current) => ({
      ...current,
      replies: this.setReplies(current, parent.id, {
        ...(page ?? EMPTY_PAGE),
        loading: true,
      }),
    }));
    this.api.getReplies(parent.id).subscribe({
      next: (response) =>
        this.patchThread(postId, (current) => ({
          ...current,
          replies: this.setReplies(current, parent.id, {
            items: response.items.map(toCommentView),
            cursor: response.nextCursor,
            loaded: true,
            loading: false,
            failed: false,
          }),
        })),
      error: (error: unknown) => this.failPageLoad(postId, error, parent.id),
    });
  }

  /** Fetches the next page of one comment's replies. */
  loadMoreReplies(postId: string, parent: CommentView): void {
    const state = this.thread(postId);
    const page = state?.replies[parent.id];
    const cursor = page?.cursor;
    if (!cursor || page.loading) {
      return;
    }
    this.patchThread(postId, (current) => ({
      ...current,
      replies: this.setReplies(current, parent.id, { ...page, loading: true }),
    }));
    this.api.getReplies(parent.id, { cursor }).subscribe({
      next: (response) =>
        this.patchThread(postId, (current) => ({
          ...current,
          replies: this.setReplies(current, parent.id, {
            ...current.replies[parent.id],
            items: [...page.items, ...response.items.map(toCommentView)],
            cursor: response.nextCursor,
            loading: false,
            failed: false,
          }),
        })),
      error: (error: unknown) => this.failPageLoad(postId, error, parent.id),
    });
  }

  /**
   * Creates a comment (a root when `parent` is absent, a reply otherwise).
   * The endpoint answers the created resource, so the tree settles with the
   * real id and author block instead of a temporary projection: a root is
   * prepended (newest first), a reply appended to its parent's loaded page
   * (oldest first). Throws the normalized `AppError` so the caller projects
   * it onto the composer.
   */
  async createComment(
    postId: string,
    content: string,
    parent?: CommentView
  ): Promise<void> {
    this.patchThread(postId, (state) => ({ ...state, creating: true }));
    try {
      const dto = await firstValueFrom(
        parent ? this.api.reply(parent.id, content) : this.api.create(postId, content)
      );
      const view = toCommentView(dto);
      this.patchThread(postId, (state) => ({
        ...this.settleCreate(state, view, parent),
        creating: false,
      }));
    } catch (error) {
      const appError = toAppError(error);
      this.logger.error(parent ? 'Failed to reply to comment' : 'Failed to create comment', {
        context: 'CommentsStore',
        data: { postId, parentId: parent?.id ?? null, status: appError.status },
      });
      this.patchThread(postId, (state) => ({ ...state, creating: false }));
      throw appError;
    }
  }

  /**
   * Withdraws the Viewer's comment: the tree removes it optimistically, or
   * turns it into a tombstone in place when it has surviving descendants
   * (the backend keeps other people's replies). A 404 means it was already
   * gone server-side, so the optimistic removal stands. Any other failure
   * rolls the tree back and rethrows for the caller to surface.
   */
  async removeComment(postId: string, comment: CommentView): Promise<void> {
    const snapshot = this.thread(postId);
    if (!snapshot) {
      return;
    }
    this.patchThread(postId, (state) => this.settleRemove(state, comment));
    try {
      await firstValueFrom(this.api.remove(comment.id));
    } catch (error) {
      const appError = toAppError(error);
      if (appError.status === 404) {
        return; // Already gone: the optimistic removal was correct.
      }
      this.logger.error('Failed to delete comment', {
        context: 'CommentsStore',
        data: { postId, commentId: comment.id, status: appError.status },
      });
      if (this.thread(postId) !== snapshot) {
        // State moved since this removal started: restore the snapshot so the
        // comment reappears exactly as it was.
        this._threads.update((threads) =>
          new Map(threads).set(postId, snapshot)
        );
      }
      throw appError;
    }
  }

  /** Clears the whole cache (e.g. on logout). */
  reset(): void {
    this._threads.set(new Map());
    this._drafts.set(new Map());
  }

  // --- internals -----------------------------------------------------------

  private settleCreate(
    state: CommentThreadState,
    view: CommentView,
    parent: CommentView | undefined
  ): CommentThreadState {
    if (!parent) {
      return {
        ...state,
        roots: { ...state.roots, items: [view, ...state.roots.items] },
        visibleDelta: state.visibleDelta + 1,
      };
    }
    const page = state.replies[parent.id];
    const base: CommentThreadState = {
      ...state,
      replies: page?.loaded
        ? {
            ...state.replies,
            [parent.id]: { ...page, items: [...page.items, view] },
          }
        : state.replies,
      visibleDelta: state.visibleDelta + 1,
    };
    // The parent may nest at any level, so its replyCount is patched
    // wherever its own level holds it.
    return this.patchCommentTree(base, parent.id, (c) => ({
      ...c,
      replyCount: c.replyCount + 1,
    }));
  }

  private settleRemove(
    state: CommentThreadState,
    comment: CommentView
  ): CommentThreadState {
    const hasSurvivors =
      comment.replyCount > 0 ||
      (state.replies[comment.id]?.items.length ?? 0) > 0;

    if (comment.parentId === null) {
      if (hasSurvivors) {
        return this.patchCommentTree(
          { ...state, visibleDelta: state.visibleDelta - 1 },
          comment.id,
          tombstone
        );
      }
      return {
        ...state,
        roots: {
          ...state.roots,
          items: state.roots.items.filter((c) => c.id !== comment.id),
        },
        visibleDelta: state.visibleDelta - 1,
      };
    }

    const page = state.replies[comment.parentId];
    const base: CommentThreadState = {
      ...state,
      replies: {
        ...state.replies,
        [comment.parentId]: hasSurvivors
          ? this.patchComment(page ?? EMPTY_PAGE, comment.id, tombstone)
          : {
              ...(page ?? EMPTY_PAGE),
              items: (page?.items ?? []).filter((c) => c.id !== comment.id),
            },
      },
      visibleDelta: state.visibleDelta - 1,
    };
    // The parent's replyCount counts tombstones, so a removed reply stays
    // counted when it becomes one, and stops counting when it vanishes.
    return hasSurvivors
      ? base
      : this.patchCommentTree(base, comment.parentId, (c) => ({
          ...c,
          replyCount: Math.max(0, c.replyCount - 1),
        }));
  }

  /** Maps the tree, patching the comment wherever its level holds it. */
  private patchCommentTree(
    state: CommentThreadState,
    commentId: string,
    patch: (comment: CommentView) => CommentView
  ): CommentThreadState {
    const replies: Record<string, CommentPage> = {};
    for (const [parentId, page] of Object.entries(state.replies)) {
      replies[parentId] = this.patchComment(page, commentId, patch);
    }
    return {
      ...state,
      roots: this.patchComment(state.roots, commentId, patch),
      replies,
    };
  }

  private patchComment(
    page: CommentPage,
    commentId: string,
    patch: (comment: CommentView) => CommentView
  ): CommentPage {
    return {
      ...page,
      items: page.items.map((c) => (c.id === commentId ? patch(c) : c)),
    };
  }

  private setReplies(
    state: CommentThreadState,
    parentId: string,
    page: CommentPage
  ): CommentThreadState['replies'] {
    return { ...state.replies, [parentId]: page };
  }

  /**
   * Settles a failed page load without faking success: roots keep their
   * failure inline (the section renders its retry row), while a replies
   * level just drops its spinner — the "View N replies" affordance returns
   * and doubles as the retry.
   */
  private failPageLoad(postId: string, error: unknown, parentId?: string): void {
    const appError = toAppError(error);
    this.logger.error('Failed to load comments page', {
      context: 'CommentsStore',
      data: { postId, parentId: parentId ?? null, status: appError.status },
    });
    this.patchThread(postId, (state) =>
      parentId
        ? {
            ...state,
            replies: {
              ...state.replies,
              [parentId]: {
                ...(state.replies[parentId] ?? EMPTY_PAGE),
                loading: false,
                failed: true,
              },
            },
          }
        : { ...state, roots: { ...state.roots, loading: false, loaded: true } }
    );
  }

  private patchThread(
    postId: string,
    patch: (state: CommentThreadState) => CommentThreadState
  ): void {
    this._threads.update((threads) => {
      const current = threads.get(postId) ?? {
        roots: EMPTY_PAGE,
        replies: {},
        creating: false,
        visibleDelta: 0,
        loadError: null,
      };
      return new Map(threads).set(postId, patch(current));
    });
  }
}

/** A removed comment that still carries other people's replies. */
function tombstone(comment: CommentView): CommentView {
  return {
    ...comment,
    isRemoved: true,
    text: '',
    authorId: '',
    authorName: '',
    authorAvatar: '',
  };
}
