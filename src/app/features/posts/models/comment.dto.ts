/**
 * Canonical Comment DTOs mirroring the backend API contract (Help Api v1).
 * See POST /api/v1/posts/{postId}/comments, GET /api/v1/posts/{postId}/comments
 * and /api/v1/comments/{commentId}/replies in the swagger spec.
 */

import { MentionResponseDto, PostAuthorResponseDto } from './post.dto';

/** The author block embedded in every comment response (same shape as posts). */
export type CommentAuthorResponseDto = PostAuthorResponseDto;

/**
 * One comment of a Post. Comments nest through `parentId` (an adjacency
 * list): roots are read at `GET /api/v1/posts/{postId}/comments`, direct
 * replies at `GET /api/v1/comments/{commentId}/replies` — one level per
 * request. A removed comment with surviving replies is a tombstone: it has
 * `content: null`, `author: null` and `removedAt` set.
 */
export interface CommentResponseDto {
  id: string;
  /** `null` for roots; the commented Comment's id for replies. */
  parentId: string | null;
  /** `null` on tombstones. */
  content: string | null;
  /** Resolved references in Content; empty on tombstones. */
  mentions: MentionResponseDto[];
  /** `null` on tombstones. */
  author: CommentAuthorResponseDto | null;
  /** ISO 8601 string. */
  createdAt: string;
  /** ISO 8601 string or `null` for live comments. */
  removedAt: string | null;
  /**
   * Direct replies of this comment, tombstones included: a navigation
   * affordance ("what the replies endpoint will return"), deliberately
   * different from the Post's `commentCount`, which counts visible comments
   * only.
   */
  replyCount: number;
}

export interface PaginatedCommentsResponseDto {
  items: CommentResponseDto[];
  nextCursor: string | null;
  /** Present only when requested with `includeTotal=true`. */
  total?: number;
}

export interface CreateCommentRequestDto {
  content: string;
}
