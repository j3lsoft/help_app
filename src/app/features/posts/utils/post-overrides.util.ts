import { MentionView } from '@shared/models/mention.model';
import { Post } from '../models/post-view.model';

/**
 * Session-local engagement overlay for one Post. The Like flag/count pair is
 * the absolute projected state (a settled like response wins); the save flag
 * follows the same model (a settled save response wins; saves have no counter).
 */
export interface PostEngagementOverride {
  hasLiked?: boolean;
  /** Projected total after a like toggle; authentic value once the API answers. */
  likeCount?: number;
  postSaved?: boolean;
}

/** A removed Post, kept as a tombstone so later pages cannot resurrect it. */
export interface RemovedPostEntry {
  /** The feed copy, when the Post also lived in the feed; `null` for API-only Posts. */
  post: Post | null;
  /** Index in the feed at removal time, so a rollback restores its place. */
  index: number;
}

/** A Post created this session, tagged with its author for per-profile projection. */
export interface CreatedPostEntry {
  post: Post;
  authorId: string;
}

/**
 * Read-only snapshot of every session-local mutation a list must apply on top
 * of its own server data. Produced by `FeedService.overrides`.
 */
export interface PostOverrides {
  removedIds: ReadonlySet<string>;
  contentPatches: ReadonlyMap<string, string>;
  /** Server-resolved spans of an edit, in UTF-16 indices. */
  mentionPatches?: ReadonlyMap<string, readonly MentionView[]>;
  engagement: ReadonlyMap<string, PostEngagementOverride>;
}

export const EMPTY_POST_OVERRIDES: PostOverrides = {
  removedIds: new Set(),
  contentPatches: new Map(),
  engagement: new Map(),
};

/**
 * Applies a tombstone, an edited caption and a like/save overlay to one Post.
 * Returns `null` when the Post was removed, so callers can `filter` it out.
 */
export function applyPostOverrides(
  post: Post,
  overrides: PostOverrides,
): Post | null {
  if (overrides.removedIds.has(post.id)) {
    return null;
  }

  let next = post;

  const content = overrides.contentPatches.get(post.id);
  if (content !== undefined) {
    next = { ...next, aboutPost: content };
  }

  const mentions = overrides.mentionPatches?.get(post.id);
  if (mentions) {
    next = { ...next, mentions: [...mentions] };
  }

  const engagement = overrides.engagement.get(post.id);
  if (engagement) {
    next = {
      ...next,
      hasLiked: engagement.hasLiked ?? next.hasLiked,
      // The like total is absolute in the overlay: it is the number the
      // Viewer is currently shown, and the authoritative count from the API
      // replaces it on settlement.
      likeCount: engagement.likeCount ?? next.likeCount,
      postSaved: engagement.postSaved ?? next.postSaved,
    };
  }

  return next;
}
