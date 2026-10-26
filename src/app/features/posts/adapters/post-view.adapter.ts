import { PostResponseDto, PostAuthorResponseDto } from '../models/post.dto';
import { Post, PostAuthor } from '../models/post-view.model';

/** Author context and optional local fallbacks for one projection. */
interface PostViewOptions {
  author: PostAuthor | null;
  /** Per-index local media (e.g. composer blob urls) when the API has none. */
  fallbackImageUrls?: string | string[];
  /** Name shown when there is no author (default `You`, own new posts). */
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
  dto: PostResponseDto,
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
 * Flattens every media piece of every Post into one ordered list, so callers
 * that need both URLs and per-image entries walk the posts only once.
 */
export function collectPostImages(posts: PostResponseDto[]): PostImageRef[] {
  return posts.reduce<PostImageRef[]>((refs, post) => {
    postImageUrls(post).forEach((image, index) => {
      refs.push({ postId: post.id, image, index });
    });
    return refs;
  }, []);
}

/**
 * Maps a server Post to the feed view-model. The embedded author block is the
 * source of truth; the provided author (session data) only backstops an empty
 * block, e.g. for an optimistic copy or a missing profile row.
 */
export function toPostView(dto: PostResponseDto, options: PostViewOptions): Post {
  const author = resolveAuthor(dto.author, options.author);
  const postImages = postImageUrls(dto, options.fallbackImageUrls);

  return {
    id: dto.id,
    userProfilePic: author?.avatarUrl || '',
    userName:
      author?.displayName || author?.username || options.fallbackName || 'You',
    username: author?.username ?? '',
    aboutPost: dto.content ?? '',
    createdAt: dto.createdAt,
    postLikes: '0',
    postComments: '0',
    postSaves: '0',
    postSaved: false,
    postImages,
    postLike: false,
  };
}

/** Embedded block when it carries data, otherwise the provided session author. */
function resolveAuthor(
  embedded: PostAuthorResponseDto,
  provided: PostAuthor | null
): PostAuthor | null {
  if (embedded.username || embedded.displayName) {
    return embedded;
  }
  return provided;
}
