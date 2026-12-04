/** One account offered by username-prefix autocomplete while composing. */
export interface MentionSuggestion {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

/** The wire shape of a resolved Mention, with offsets in Unicode code points. */
export interface MentionSpan {
  userId: string;
  username: string;
  startOffset: number;
  endOffset: number;
}

/**
 * A resolved Mention positioned for rendering. The adapter converts the
 * contract's code-point offsets to UTF-16 indices so a view can slice its
 * JavaScript string directly.
 */
export interface MentionView {
  userId: string;
  /** Current profile username resolved at read time (may differ from the text). */
  username: string;
  /** UTF-16 index of the leading `@`, inclusive. */
  startOffset: number;
  /** UTF-16 index one past the handle, exclusive. */
  endOffset: number;
}
