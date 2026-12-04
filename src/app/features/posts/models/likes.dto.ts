/**
 * DTOs for the Like engagement contract (Help Api v1): the idempotent
 * like/unlike endpoints and the Viewer's private liked-posts list.
 */
import {
  MediaReferenceResponseDto,
  MentionResponseDto,
  PostAuthorResponseDto,
} from './post.dto';

/** Answer of `POST /api/v1/posts/{postId}/like` — authoritative like state. */
export interface PostLikeResponseDto {
  /** Total likes the post carries after this like. */
  likeCount: number;
  /** Always `true` after a like (the endpoint is idempotent). */
  hasLiked: boolean;
}

/**
 * One entry of the Viewer's private LikedPosts (`GET /api/v1/me/likes`),
 * ordered from the most recently liked.
 */
export interface LikedPostResponseDto {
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
  /** When the Viewer liked the post; LikedPosts is ordered by this. */
  likedAt: string;
  likeCount: number;
  /** Total visible comments the post carries, embedded at read time. */
  commentCount: number;
  hasLiked: true;
  /** Whether the Viewer has also saved this post, resolved from their mark. */
  hasSaved: boolean;
}

export interface PaginatedLikedPostsResponseDto {
  items: LikedPostResponseDto[];
  nextCursor: string | null;
  /** Only present when `includeTotal` was requested (the app omits it). */
  total?: number;
}
