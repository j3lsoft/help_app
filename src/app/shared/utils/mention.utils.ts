import { Observable, catchError, debounceTime, distinctUntilChanged, map, of, switchMap } from 'rxjs';
import {
  MentionSpan,
  MentionSuggestion,
  MentionView,
} from '@shared/models/mention.model';
import { HashtagSegment, splitHashtagSegments } from './hashtag.utils';

/** Minimum prefix accepted by the suggest endpoint, in code points. */
const MIN_SUGGEST_PREFIX = 2;

interface CaretTarget {
  value?: string | null;
  selectionStart?: number | null;
  getInputElement?: () => Promise<{ selectionStart: number | null }>;
}

/**
 * Reads a composer caret from an `ion-textarea`, whose selection lives on the
 * native textarea behind `getInputElement()`. Test doubles may supply the
 * selection directly. The caller receives the query once it is known.
 */
export function readMentionQuery(
  target: CaretTarget,
  value: string,
  onQuery: (query: string | null, caret: number) => void
): void {
  const immediate = target.selectionStart;
  if (immediate !== null && immediate !== undefined) {
    onQuery(currentMentionQuery(value, immediate), immediate);
    return;
  }
  if (typeof target.getInputElement === 'function') {
    void target.getInputElement().then((native) => {
      const caret = native.selectionStart ?? value.length;
      onQuery(currentMentionQuery(value, caret), caret);
    });
    return;
  }
  onQuery(currentMentionQuery(value), value.length);
}

interface MentionSuggestApi {
  suggestUsernames(
    prefix: string
  ): Observable<{ items: readonly MentionSuggestion[] }>;
}

/** One shared autocomplete pipeline for the Post, Comment and Reply composers. */
export function mentionSuggestions(
  query$: Observable<string | null>,
  api: MentionSuggestApi
): Observable<readonly MentionSuggestion[]> {
  return query$.pipe(
    debounceTime(300),
    distinctUntilChanged(),
    switchMap((query) => {
      if (!query || [...query].length < MIN_SUGGEST_PREFIX) {
        return of<readonly MentionSuggestion[]>([]);
      }
      return api.suggestUsernames(query).pipe(
        map((response) => response.items),
        catchError(() => of<readonly MentionSuggestion[]>([]))
      );
    })
  );
}

/**
 * One rendered piece of Content. A token carries either a hashtag or a
 * Mention; plain pieces carry neither.
 */
export interface ContentSegment extends HashtagSegment {
  mention?: MentionView;
}

/**
 * Converts the contract's code-point spans to UTF-16 indices, the only unit
 * a JavaScript string can slice. One pass builds the boundary table; each
 * mention then reads its two boundaries from it.
 */
export function toMentionViews(
  content: string | null,
  mentions: readonly MentionSpan[] = []
): MentionView[] {
  if (!content || mentions.length === 0) {
    return [];
  }

  const utf16Boundary = [0];
  let units = 0;
  for (const codePoint of [...content]) {
    units += codePoint.length;
    utf16Boundary.push(units);
  }

  return mentions.map((mention) => ({
    userId: mention.userId,
    username: mention.username,
    startOffset: utf16Boundary[mention.startOffset] ?? units,
    endOffset: utf16Boundary[mention.endOffset] ?? units,
  }));
}

/** The `@prefix` being typed at the caret, without the `@` or boundary. */
const MENTION_QUERY = /(^|[^\p{L}\p{N}._@])@([\p{L}\p{N}._]*)$/u;

/** The `@prefix` ending at the caret, without the `@`; `null` outside a token. */
export function currentMentionQuery(
  text: string,
  caret: number = text.length
): string | null {
  const match = MENTION_QUERY.exec(text.slice(0, caret));
  return match ? (match[2] ?? '') : null;
}

/** A completed mention plus the caret position just after it. */
export interface MentionCompletion {
  text: string;
  caret: number;
}

/** Replaces the `@prefix` ending at the caret with `@username` and a space. */
export function completeMention(
  text: string,
  username: string,
  caret: number = text.length
): MentionCompletion {
  const before = text.slice(0, caret);
  const after = text.slice(caret);
  const match = MENTION_QUERY.exec(before);
  if (!match) {
    return { text, caret };
  }
  const tokenStart = before.length - (match[2] ?? '').length - 1;
  const spacer = /^\s/u.test(after) ? '' : ' ';
  const completed = before.replace(MENTION_QUERY, (_, boundary: string) =>
    `${boundary}@${username}${spacer}`
  );
  return {
    text: completed + after,
    caret: tokenStart + 1 + username.length + spacer.length,
  };
}

/** Text-only form of `completeMention`, kept for callers that do not need the caret. */
export function completeMentionQuery(
  text: string,
  username: string,
  caret: number = text.length
): string {
  return completeMention(text, username, caret).text;
}

interface MentionTextarea {
  getInputElement?: () => Promise<HTMLTextAreaElement>;
  setFocus?: () => Promise<void>;
}

/**
 * Puts the caret back where the picked mention ended. Ionic's `ion-textarea`
 * exposes the native textarea through `getInputElement()`, which is the only
 * element that owns selection and focus.
 */
export function restoreMentionFocus(
  textarea: MentionTextarea | null | undefined,
  caret: number,
  text?: string
): void {
  if (!textarea) {
    return;
  }
  // Wait for Angular's binding to write the completed value to the textarea.
  setTimeout(() => {
    if (typeof textarea.getInputElement !== 'function') {
      void textarea.setFocus?.();
      return;
    }
    void textarea.getInputElement().then((native) => {
      native.focus();
      if (text !== undefined && native.value !== text) {
        native.value = text;
      }
      const at = Math.min(caret, native.value.length);
      native.setSelectionRange(at, at);
    });
  }, 0);
}

/** One piece of a draft: plain text or a token being composed. */
export interface DraftTokenSegment {
  text: string;
  token?: 'mention' | 'hashtag';
}

interface DraftTokenSpan {
  start: number;
  end: number;
  token: 'mention' | 'hashtag';
}

/**
 * Locates syntactically valid `@username` and `#tag` tokens in a draft for
 * visual feedback only. It never rewrites Content and never decides whether
 * the account exists: resolution still belongs to the backend.
 */
export function draftHighlightSegments(text: string): DraftTokenSegment[] {
  const spans: DraftTokenSpan[] = [];
  const mentionPattern = /(^|[^\p{L}\p{N}._@])@([\p{L}\p{N}._]{2,30})/gu;
  let match: RegExpExecArray | null;

  while ((match = mentionPattern.exec(text)) !== null) {
    const username = (match[2] ?? '').replace(/\.+$/u, '');
    if (
      username.length < 2 ||
      username.startsWith('.') ||
      username.includes('..')
    ) {
      continue;
    }
    const start = (match.index ?? 0) + (match[1] ?? '').length;
    spans.push({ start, end: start + 1 + username.length, token: 'mention' });
  }

  const hashtagPattern = /#[\p{L}\p{N}_]+/gu;
  while ((match = hashtagPattern.exec(text)) !== null) {
    spans.push({
      start: match.index,
      end: match.index + match[0].length,
      token: 'hashtag',
    });
  }

  spans.sort((left, right) => left.start - right.start);

  const segments: DraftTokenSegment[] = [];
  let cursor = 0;
  for (const span of spans) {
    if (span.start < cursor) {
      continue;
    }
    if (span.start > cursor) {
      segments.push({ text: text.slice(cursor, span.start) });
    }
    segments.push({ text: text.slice(span.start, span.end), token: span.token });
    cursor = span.end;
  }
  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}

interface TokenSpan {
  start: number;
  end: number;
  hashtag?: string;
  mention?: MentionView;
}

/**
 * Splits Content into plain text and tappable tokens. Hashtags keep the
 * client-side parser (the server array has no offsets); Mention spans come
 * from the server and are already UTF-16 indices.
 */
export function splitContentSegments(
  text: string,
  mentions: readonly MentionView[] = []
): ContentSegment[] {
  const spans: TokenSpan[] = [];
  let position = 0;
  for (const segment of splitHashtagSegments(text)) {
    if (segment.hashtag) {
      spans.push({
        start: position,
        end: position + segment.text.length,
        hashtag: segment.hashtag,
      });
    }
    position += segment.text.length;
  }

  for (const mention of mentions) {
    if (
      mention.startOffset >= 0 &&
      mention.endOffset > mention.startOffset &&
      mention.endOffset <= text.length
    ) {
      spans.push({
        start: mention.startOffset,
        end: mention.endOffset,
        mention,
      });
    }
  }

  spans.sort((left, right) => left.start - right.start);

  const segments: ContentSegment[] = [];
  let cursor = 0;
  for (const span of spans) {
    const start = Math.max(span.start, cursor);
    if (start > cursor) {
      segments.push({ text: text.slice(cursor, start) });
    }
    if (span.end > start) {
      segments.push({
        text: text.slice(start, span.end),
        ...(span.hashtag ? { hashtag: span.hashtag } : {}),
        ...(span.mention ? { mention: span.mention } : {}),
      });
      cursor = span.end;
    }
  }

  if (cursor < text.length) {
    segments.push({ text: text.slice(cursor) });
  }
  return segments;
}
