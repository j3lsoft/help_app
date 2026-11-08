import { Injectable, inject, signal } from '@angular/core';
import { isHandled, toAppError } from '@core/utils/app-error.utils';
import { LoggerService } from '@core/services/logger.service';
import { NotificationService } from '@core/services/notification.service';
import {
  PostEngagementOverride,
} from '../utils/post-overrides.util';
import { PostLikeResponseDto } from '../models/likes.dto';
import { LikesApiService } from './likes-api.service';

/** Current projected like state of one Post, whatever surface the caller owns. */
export interface LikeView {
  id: string;
  /** Whether the Viewer is currently shown the post as liked. */
  hasLiked: boolean;
  /** The like total the Viewer is currently shown; absent when unknown. */
  likeCount?: number;
}

/** Current projected save state of one Post (session-local, no server counters). */
export interface SaveView {
  id: string;
  postSaved?: boolean;
}

const ERROR_MESSAGE = 'Could not update like. Please try again.';

/**
 * Session-wide store of the like/save engagement overlay. Every surface
 * (feed, profile, post detail) reads and writes the same map, so a like made
 * in one list is visible in the others immediately, and the authoritative
 * count returned by the like endpoint conciliates the optimistic value.
 *
 * The overlay holds the absolute projected state: the like total the Viewer
 * is shown. On a like, the server answer replaces it; on an unlike, the
 * DELETE answers without a counter, so the client-trusted decrement stands
 * until the next authoritative read.
 */
@Injectable({
  providedIn: 'root',
})
export class EngagementStore {
  private readonly likesApi = inject(LikesApiService);
  private readonly notification = inject(NotificationService);
  private readonly logger = inject(LoggerService);

  private readonly _engagement = signal<
    ReadonlyMap<string, PostEngagementOverride>
  >(new Map());

  /** Like/save overlay every projected list applies on top of its server data. */
  readonly engagement = this._engagement.asReadonly();

  /** Viewer's like state: the overlay wins over the server/base flag. */
  hasLiked(postId: string, base = false): boolean {
    return this._engagement().get(postId)?.hasLiked ?? base;
  }

  /** Viewer's like total: the overlay wins over the server/base count. */
  likeCount(postId: string, base?: number): number | undefined {
    const override = this._engagement().get(postId);
    if (!override) {
      return base;
    }
    return override.likeCount !== undefined ? override.likeCount : base;
  }

  /** Viewer's save state: the overlay wins over the projected base flag. */
  postSaved(postId: string, base = false): boolean {
    return this._engagement().get(postId)?.postSaved ?? base;
  }

  /**
   * Optimistic toggle with a write-through request. A failed request rolls
   * the overlay back to the state before the tap, with a single error toast.
   * Either settlement or rollback only applies while this toggle's entry is
   * still the latest write for the post, so a newer tap is never clobbered.
   */
  toggleLike(view: LikeView): void {
    const snapshot = this._engagement().get(view.id);
    const nextFlag = !view.hasLiked;
    const nextCount =
      view.likeCount === undefined
        ? undefined
        : Math.max(0, view.likeCount + (nextFlag ? 1 : -1));

    const entry: PostEngagementOverride = {
      ...snapshot,
      hasLiked: nextFlag,
      likeCount: nextCount,
    };
    this._engagement.update((map) => new Map(map).set(view.id, entry));

    if (nextFlag) {
      this.likesApi.like(view.id).subscribe({
        next: (response) => this.settle(view.id, entry, response),
        error: (error: unknown) =>
          this.fail('like', view.id, snapshot, entry, error),
      });
    } else {
      this.likesApi.unlike(view.id).subscribe({
        error: (error: unknown) =>
          this.fail('unlike', view.id, snapshot, entry, error),
      });
    }
  }

  /** Session-local save toggle; no backend contract, no request. */
  toggleSave(view: SaveView): void {
    this._engagement.update((map) => {
      const current = map.get(view.id) ?? {};
      const nextFlag = !(view.postSaved ?? false);
      const nextDelta = (current.saveDelta ?? 0) + (nextFlag ? 1 : -1);
      return new Map(map).set(view.id, {
        ...current,
        postSaved: nextFlag,
        saveDelta: nextDelta,
      });
    });
  }

  /** Clears the whole overlay (e.g. on logout). */
  reset(): void {
    this._engagement.set(new Map());
  }

  /**
   * Conciliates with the authoritative answer of a like, but only while this
   * toggle's entry is still the latest write: a newer toggle keeps its own
   * optimistic state until its own request answers.
   */
  private settle(
    postId: string,
    entry: PostEngagementOverride,
    response: PostLikeResponseDto,
  ): void {
    if (this._engagement().get(postId) !== entry) {
      return;
    }
    this._engagement.update((map) =>
      new Map(map).set(postId, {
        hasLiked: response.hasLiked,
        likeCount: response.likeCount,
      })
    );
  }

  private fail(
    action: 'like' | 'unlike',
    postId: string,
    snapshot: PostEngagementOverride | undefined,
    entry: PostEngagementOverride,
    error: unknown,
  ): void {
    // Restore the state exactly as it was before the toggle, but only when
    // this toggle's entry is still the latest write; a newer tap owns the
    // state and its own response will settle it.
    if (this._engagement().get(postId) === entry) {
      this._engagement.update((map) => {
        const next = new Map(map);
        if (snapshot) {
          next.set(postId, snapshot);
        } else {
          next.delete(postId);
        }
        return next;
      });
    }

    const appError = toAppError(error);
    this.logger.error(`Failed to ${action} post`, {
      context: 'EngagementStore',
      data: { postId, status: appError.status },
    });
    // Technical errors already toast + mark handled at the interceptor; a
    // second toast for the same failure would be duplicate UX noise.
    if (!isHandled(appError)) {
      void this.notification.showError(ERROR_MESSAGE);
    }
  }
}
