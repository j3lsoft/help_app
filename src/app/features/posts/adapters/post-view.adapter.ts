import { toMentionViews } from '@shared/utils/mention.utils';
import {
  MediaReferenceResponseDto,
  MentionResponseDto,
  PostAuthorResponseDto,
} from '../models/post.dto';
import { Post, PostAuthor } from '../models/post-view.model';

/**
 * The fields any Post read source carries for the projection. `PostResponseDto`
 * (UserPosts, detail, LikedPosts, SavedPosts) and the feed item both satisfy it
 * structurally, so one projection serves every source.
 */
export interface PostSourceDto {
  id: string;
  content: string | null;
  media: Pick<
    MediaReferenceResponseDto,
    'id' | 'mediaFileId' | 'position' | 'publicUrl'
  >[];
  author: Pick<
    PostAuthorResponseDto,
    'id' | 'username' | 'displayName' | 'avatarUrl'
  >;
  createdAt: string;
  likeCount: number;
  hasLiked: boolean;
  hasSaved: boolean;
  /** Embedded at read time by newer reads; absent in older cached shapes. */
  commentCount?: number;
  /** Server references; absent on session-created Posts and older read shapes. */
  mentions?: MentionResponseDto[];
}

/** Author context and optional local fallbacks for one projection. */
interface PostViewOptions {
  author: PostAuthor | null;
  /** Per-index local media (e.g. composer blob urls) when the API has none. */
  fallbackImageUrls?: string | string[];
  /** Name shown when there is no author at all (default `You`). */
  fallbackName?: string;
}

/** One media piece of one Post, in carousel position order. */
interface PostImageRef {
  postId: string;
  image: string;
  index: number;
}

function normalizeFallbackUrls(fallback: string | string[] | undefined): string[] {
  if (fallback === undefined) return [];
  return Array.isArray(fallback) ? fallback : [fallback];
}

/** Ordered carousel URLs from API media, with optional per-index local fallbacks. */
export function postImageUrls(
  dto: PostSourceDto,
  fallbackImageUrls?: string | string[],
): string[] {
  const fallbacks = normalizeFallbackUrls(fallbackImageUrls);
  const sorted = [...dto.media].sort((a, b) => a.position - b.position);

  if (sorted.length === 0) {
    return fallbacks.filter((url) => url.length > 0);
  }

  const urls = sorted.map((ref, index) => {
    const fromApi = ref.publicUrl?.trim() ?? '';
    if (fromApi.length > 0) {
      return fromApi;
    }
    return fallbacks[index] ?? fallbacks[0] ?? '';
  });

  return urls.filter((url) => url.length > 0);
}

/**
 * Ordered media file ids for the edit contract: a `PUT` replaces the resource,
 * so the current carousel order is re-sent as-is.
 */
export function postMediaIds(dto: PostSourceDto): string[] {
  return [...dto.media]
    .sort((a, b) => a.position - b.position)
    .map((media) => media.mediaFileId);
}

/**
 * Flattens every media piece of every Post into one ordered list, so callers
 * that need both URLs and per-image entries walk the posts only once.
 */
export function collectPostImages(posts: PostSourceDto[]): PostImageRef[] {
  return posts.reduce<PostImageRef[]>((refs, post) => {
    postImageUrls(post).forEach((image, index) => {
      refs.push({ postId: post.id, image, index });
    });
    return refs;
  }, []);
}

/**
 * Maps any Post read source to the shared view-model. The embedded author
 * block wins for identity; the provided author (session data) only backstops
 * an empty block — and a missing avatar, since the embedded profile row may
 * carry no picture while the Viewer's session copy of their own Post does.
 */
export function toPostView(dto: PostSourceDto, options: PostViewOptions): Post {
  const nameSource = resolveAuthor(dto.author, options.author);
  const postImages = postImageUrls(dto, options.fallbackImageUrls);

  return {
    id: dto.id,
    userProfilePic: dto.author.avatarUrl || options.author?.avatarUrl || '',
    userName:
      nameSource?.displayName ||
      nameSource?.username ||
      (options.fallbackName ?? 'You'),
    username: nameSource?.username ?? '',
    aboutPost: dto.content ?? '',
    mentions: dto.mentions
      ? toMentionViews(dto.content, dto.mentions)
      : undefined,
    createdAt: dto.createdAt,
    likeCount: dto.likeCount,
    commentCount: dto.commentCount,
    hasLiked: dto.hasLiked,
    postImages,
    postSaved: dto.hasSaved,
  };
}

/** Embedded block when it carries data, otherwise the provided session author. */
function resolveAuthor(
  embedded: PostSourceDto['author'],
  provided: PostAuthor | null
): PostAuthor | null {
  if (embedded.username || embedded.displayName) {
    return embedded;
  }
  return provided;
}
