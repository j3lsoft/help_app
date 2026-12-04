/**
 * DTOs for the Save engagement contract (Help Api v1): the idempotent
 * save/unsave endpoints and the Viewer's private saved-posts list.
 */
import {
  MediaReferenceResponseDto,
  MentionResponseDto,
  PostAuthorResponseDto,
} from './post.dto';

/** Answer of `POST /api/v1/posts/{postId}/save` — authoritative save state. */
export interface PostSaveResponseDto {
  /** Always `true` after a save (the endpoint is idempotent). */
  hasSaved: true;
}

/**
 * One entry of the Viewer's private SavedPosts (`GET /api/v1/me/saves`),
 * ordered from the most recently saved. Same shape as the UserPosts item, plus
 * the save state columns.
 */
export interface SavedPostResponseDto {
  id: string;
  authorId: string;
  /** The author's public profile, embedded at read time. */
  author: PostAuthorResponseDto;
  content: string | null;
  media: MediaReferenceResponseDto[];
  hashtags: string[];
  mentions: MentionResponseDto[];
  status: 'published';
  createdAt: string;
  updatedAt: string;
  /** When the Viewer saved the post; SavedPosts is ordered by this. */
  savedAt: string;
  likeCount: number;
  /** Total visible comments the post carries, embedded at read time. */
  commentCount: number;
  hasLiked: boolean;
  /** Always `true`: this is the Viewer's own list. */
  hasSaved: true;
}

export interface PaginatedSavedPostsResponseDto {
  items: SavedPostResponseDto[];
  nextCursor: string | null;
  /** Only present when `includeTotal` was requested (the app omits it). */
  total?: number;
}
