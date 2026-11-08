/**
 * UI projection of a server Post, rendered by the post card and profile lists.
 * Engagement field names match the backend contract (`likeCount`, `hasLiked`).
 */
export interface Post {
  id: string;
  userProfilePic: string;
  userName: string;
  /** Author handle without the leading `@`. */
  username: string;
  aboutPost: string;
  /**
   * Engagement totals, embedded at read time by the server. `likeCount` comes
   * on every publish-read; other counters stay absent until the backend
   * exposes them, and the card hides unknown counters instead of rendering
   * fabricated numbers (see docs/adr/0011).
   */
  likeCount?: number;
  postComments?: string;
  postSaves?: string;
  postSaved?: boolean;
  /** Ordered carousel images. Empty for text-only Posts. */
  postImages: string[];
  /** Whether the authenticated Viewer has liked this Post (`hasLiked`). */
  hasLiked: boolean;
  /** ISO publish date, rendered as relative time in the masthead. */
  createdAt?: string;
}

/**
 * Minimal author fields needed to render a feed Post. Satisfied by both the
 * authenticated `AuthUserDto` (own posts) and `PublicProfileResponseDto`
 * (another user's Profile Posts).
 */
export interface PostAuthor {
  displayName?: string | null;
  username?: string | null;
  avatarUrl?: string | null;
}
