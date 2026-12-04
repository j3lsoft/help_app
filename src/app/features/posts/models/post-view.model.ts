import { MentionView } from '@shared/models/mention.model';

/**
 * UI projection of a server Post, rendered by the post card, the profile
 * lists and the post detail. Engagement field names match the backend
 * contract (`likeCount`, `hasLiked`, `postSaved`).
 */
export interface Post {
  id: string;
  userProfilePic: string;
  userName: string;
  /** Author handle without the leading `@`. */
  username: string;
  aboutPost: string;
  /**
   * Resolved mentions with UTF-16 offsets into `aboutPost`. Absent on
   * session-created Posts, which have no server references yet.
   */
  mentions?: MentionView[];
  /**
   * Engagement state, embedded at read time by the server. `likeCount` and
   * `commentCount` are the counters with a contract; saves are private, so
   * they carry the Viewer's `postSaved` flag and no count of their own (see
   * docs/adr/0004). A counter the read does not embed stays absent — no zero
   * is invented.
   */
  likeCount?: number;
  /** Total visible comments the Post carries, embedded at read time. */
  commentCount?: number;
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
