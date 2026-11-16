/**
 * DTOs for the Home Feed read endpoint (`GET /api/v1/feed`).
 *
 * The feed item is a distinct shape from `PostResponseDto`: it embeds the
 * author, carries no `authorId` nor hashtags, but the Like engagement is
 * embedded at read time (`likeCount`/`hasLiked`), so the feed card renders
 * real counters.
 */

export interface FeedAuthorResponseDto {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface FeedMediaResponseDto {
  id: string;
  mediaFileId: string;
  position: number;
  publicUrl: string;
  mimeType: string;
}

export interface FeedItemResponseDto {
  id: string;
  content: string | null;
  status: 'published';
  createdAt: string;
  updatedAt: string;
  media: FeedMediaResponseDto[];
  author: FeedAuthorResponseDto;
  /** Total likes the post carries, embedded at read time. */
  likeCount: number;
  /** Total visible comments the post carries, embedded at read time. */
  commentCount: number;
  /** Whether the authenticated user has liked this post. */
  hasLiked: boolean;
  /**
   * Whether the authenticated user has saved this post. Saves are private
   * (no count travels on any contract).
   */
  hasSaved: boolean;
}

export interface PaginatedFeedResponseDto {
  items: FeedItemResponseDto[];
  nextCursor: string | null;
  /** Only present when `includeTotal` was requested. */
  total?: number;
}
