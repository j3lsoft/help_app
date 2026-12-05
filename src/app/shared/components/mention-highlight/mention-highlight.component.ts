import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  DraftTokenSegment,
  draftHighlightSegments,
} from '@shared/utils/mention.utils';

/**
 * Visual mirror of a draft shown behind a transparent-text textarea. It marks
 * `@username` tokens so the author can see them as mentions while typing;
 * the real input keeps the value, caret and selection.
 */
@Component({
  selector: 'app-mention-highlight',
  templateUrl: './mention-highlight.component.html',
  styleUrls: ['./mention-highlight.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MentionHighlightComponent {
  readonly text = input('');
  readonly segments = computed<DraftTokenSegment[]>(() =>
    draftHighlightSegments(this.text())
  );
}
