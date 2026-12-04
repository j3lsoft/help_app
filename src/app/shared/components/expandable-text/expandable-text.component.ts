import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { MentionView } from '@shared/models/mention.model';
import { FEED_TEXT_LIMIT, smartTruncate } from '@shared/utils/smart-truncate.utils';
import {
  ContentSegment,
  splitContentSegments,
} from '@shared/utils/mention.utils';

/**
 * Inline text with a smart cut at ~280 chars. Shows "…Show more" to expand.
 * Expansion is one-way: once expanded the toggle disappears and there is no
 * collapse. Resets when the bound text changes (e.g. the post is edited).
 * Hashtag and Mention tokens render as tappable segments and emit
 * `hashtagTap` / `mentionTap`.
 */
@Component({
  selector: 'app-expandable-text',
  standalone: true,
  templateUrl: './expandable-text.component.html',
  styleUrls: ['./expandable-text.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpandableTextComponent {
  readonly text = input.required<string>();
  readonly limit = input<number>(FEED_TEXT_LIMIT);
  /** Comments render their whole body; only feed cards truncate. */
  readonly truncate = input(true);
  /** Server-resolved spans; UTF-16 indices into `text`. */
  readonly mentions = input<readonly MentionView[]>([]);

  /** Tag (without `#`) of a tapped hashtag token. */
  readonly hashtagTap = output<string>();
  /** Current username of the person a tapped Mention points to. */
  readonly mentionTap = output<string>();

  readonly expanded = signal(false);
  private readonly truncation = computed(() =>
    this.truncate()
      ? smartTruncate(this.text(), this.limit())
      : { preview: this.text(), isTruncated: false }
  );
  private readonly contentRef = viewChild.required<ElementRef<HTMLElement>>('content');

  readonly isTruncated = computed(() => this.truncation().isTruncated);
  readonly displayText = computed(() =>
    this.expanded() ? this.text().replace(/\s+$/u, '') : this.truncation().preview,
  );
  readonly isCollapsedView = computed(() => this.isTruncated() && !this.expanded());

  /**
   * Segments to render. A truncated preview can cut a hashtag token in half,
   * so the trailing token of a collapsed truncation stays plain text instead
   * of linking to a half tag.
   */
  readonly segments = computed<ContentSegment[]>(() => {
    const segments = splitContentSegments(this.displayText(), this.mentions());
    const last = segments[segments.length - 1];
    if (this.isCollapsedView() && (last?.hashtag || last?.mention)) {
      segments[segments.length - 1] = { text: last.text };
    }
    return segments;
  });

  constructor() {
    // Reset expansion when the bound text changes (e.g. the post is edited),
    // so a different body never renders already expanded.
    effect(() => {
      this.text();
      this.expanded.set(false);
    });
  }

  onHashtagTap(hashtag: string): void {
    this.hashtagTap.emit(hashtag);
  }

  onMentionTap(username: string): void {
    this.mentionTap.emit(username);
  }

  expand(): void {
    this.expanded.set(true);
    // The toggle unmounts on expand; move focus to the text so keyboard and
    // screen-reader users keep their position instead of falling back to body.
    this.contentRef().nativeElement.focus();
  }
}
