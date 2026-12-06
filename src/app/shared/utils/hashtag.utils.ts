/**
 * Client-side mirror of the backend hashtag extraction rules
 * (write-time tokens starting with `#`, Unicode letters/digits/underscore).
 */

import {
  Observable,
  catchError,
  debounceTime,
  distinctUntilChanged,
  map,
  of,
  switchMap,
} from 'rxjs';

/** Hard cap the backend enforces per Post; extras are dropped silently. */
export const HASHTAG_LIMIT = 10;

const HASHTAG_TOKEN = /#[\p{L}\p{N}_]+/gu;

/** A piece of rendered text; `hashtag` holds the token without the `#`. */
export interface HashtagSegment {
  text: string;
  hashtag?: string;
}

/** Lowercased, deduped hashtags of a Post content, capped like the backend. */
export function extractHashtags(content: string): string[] {
  const matches = content.match(HASHTAG_TOKEN) ?? [];
  const unique = new Set(matches.map((token) => token.slice(1).toLowerCase()));
  return [...unique].slice(0, HASHTAG_LIMIT);
}

/** Unique lowercase hashtags in a content, without the backend cap. */
export function countHashtags(content: string): number {
  const matches = content.match(HASHTAG_TOKEN) ?? [];
  return new Set(matches.map((token) => token.slice(1).toLowerCase())).size;
}

/** Splits text into plain and hashtag segments for inline rendering. */
export function splitHashtagSegments(text: string): HashtagSegment[] {
  const segments: HashtagSegment[] = [];
  const regex = new RegExp(HASHTAG_TOKEN.source, 'gu');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const start = match.index;
    if (start > lastIndex) {
      segments.push({ text: text.slice(lastIndex, start) });
    }
    segments.push({ text: match[0], hashtag: match[0].slice(1) });
    lastIndex = start + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex) });
  }

  return segments;
}

/**
 * The `#partial` being typed at the caret, without the `#`; `null` when the
 * caret is not inside a hashtag token.
 */
export function currentHashtagQuery({ text, caret }: ContentCaret): string | null {
  const match = /#([\p{L}\p{N}_]*)$/u.exec(text.slice(0, caret));
  return match ? (match[1] ?? '') : null;
}

/** Content and the caret where the Author is typing inside it. */
export interface ContentCaret {
  text: string;
  caret: number;
}

/** A completed hashtag plus the caret position just after it. */
export interface HashtagCompletion {
  text: string;
  caret: number;
}

/**
 * Replaces the `#partial` ending at the caret with `#hashtag` and a space
 * (or none when the text after the caret already opens with whitespace).
 */
export function completeHashtag(
  { text, caret }: ContentCaret,
  hashtag: string
): HashtagCompletion {
  const before = text.slice(0, caret);
  const after = text.slice(caret);
  const match = /#[\p{L}\p{N}_]*$/u.exec(before);
  if (!match) {
    return { text, caret };
  }
  const tokenStart = before.length - match[0].length;
  const spacer = /^\s/u.test(after) ? '' : ' ';
  return {
    text:
      before.replace(/#[\p{L}\p{N}_]*$/u, `#${hashtag}${spacer}`) + after,
    caret: tokenStart + 1 + hashtag.length + spacer.length,
  };
}

interface HashtagSuggestApi {
  getHashtagSuggestions(
    prefix: string
  ): Observable<{ items: readonly string[] }>;
}

/** One shared autocomplete pipeline for the Post, Comment and Reply composers. */
export function hashtagSuggestions(
  query$: Observable<string | null>,
  api: HashtagSuggestApi,
  limit: number = HASHTAG_LIMIT
): Observable<readonly string[]> {
  return query$.pipe(
    debounceTime(300),
    distinctUntilChanged(),
    switchMap((query) => {
      if (!query || [...query].length < 2) {
        return of<readonly string[]>([]);
      }
      return api.getHashtagSuggestions(query).pipe(
        map((response) => response.items.slice(0, limit)),
        catchError(() => of<readonly string[]>([]))
      );
    })
  );
}
