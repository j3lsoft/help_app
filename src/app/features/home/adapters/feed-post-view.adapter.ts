import { Post } from '@features/posts/models/post-view.model';
import { FeedItemResponseDto } from '../models/feed.dto';

/**
 * Maps one feed item to the shared Post view-model.
 *
 * The feed embeds the author, so the card renders real handles instead of the
 * session fallback. The Like engagement (`likeCount`/`hasLiked`) comes embedded
 * in the read contract; other counters stay absent until the backend exposes
 * them.
 */
export function toFeedPostView(item: FeedItemResponseDto): Post {
  const postImages = [...item.media]
    .sort((a, b) => a.position - b.position)
    .map((media) => media.publicUrl)
    .filter((url) => url.trim().length > 0);

  return {
    id: item.id,
    userProfilePic: item.author.avatarUrl ?? '',
    userName: item.author.displayName || item.author.username,
    username: item.author.username,
    aboutPost: item.content ?? '',
    createdAt: item.createdAt,
    likeCount: item.likeCount,
    hasLiked: item.hasLiked,
    postImages,
    postSaved: false,
  };
}
