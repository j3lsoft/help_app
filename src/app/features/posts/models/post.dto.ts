/**
 * Canonical Post DTOs mirroring the backend API contract (Help Api v1).
 * See POST /api/v1/posts and /api/v1/posts/{id} in the swagger spec.
 */

type PostStatus = 'published' | 'draft' | 'scheduled';

/** One media piece of one Post, in carousel position order. */
export interface MediaReferenceResponseDto {
  id: string;
  mediaFileId: string;
  position: number;
  publicUrl: string;
  mimeType: string;
}

/** The author block embedded in every post response (same shape as the feed). */
export interface PostAuthorResponseDto {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

/**
 * One resolved reference inside Content. Offsets are Unicode code points,
 * include the leading `@` and have an exclusive end. `username` is the
 * current profile handle, resolved at read time rather than frozen in text.
 */
export interface MentionResponseDto {
  userId: string;
  username: string;
  startOffset: number;
  endOffset: number;
}

export interface PostResponseDto {
  id: string;
  authorId: string;
  /** The author's public profile, embedded at read time. */
  author: PostAuthorResponseDto;
  content: string | null;
  media: MediaReferenceResponseDto[];
  /** Hashtags extracted from the content at write time (lowercased, max 10). */
  hashtags: string[];
  /** Resolved references in the content; always present, empty when none. */
  mentions: MentionResponseDto[];
  status: PostStatus;
  createdAt: string;
  updatedAt: string;
  /** Total likes the post carries, embedded at read time. */
  likeCount: number;
  /** Total visible comments the post carries, embedded at read time. */
  commentCount: number;
  /** Whether the viewer has liked this post; `false` for anonymous viewers. */
  hasLiked: boolean;
  /**
   * Whether the viewer has saved this post; `false` for anonymous viewers.
   * Saves are private: only the viewer's own mark exists, there is no save
   * count.
   */
  hasSaved: boolean;
}

export interface PaginatedPostsResponseDto {
  items: PostResponseDto[];
  nextCursor: string | null;
  total?: number;
}

/** `GET /api/v1/posts/hashtags/suggest` — matching tags without the leading `#`. */
export interface HashtagSuggestionsResponseDto {
  items: string[];
}

export interface CreatePostRequestDto {
  content?: string | null;
  mediaIds?: string[] | null;
}

export interface EditPostRequestDto {
  content?: string | null;
  mediaIds?: string[] | null;
}
