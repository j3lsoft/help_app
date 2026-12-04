import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { MentionSuggestion } from '@shared/models/mention.model';

/** The shared username picker used by the Post, Comment and Reply composers. */
@Component({
  selector: 'app-mention-picker',
  templateUrl: './mention-picker.component.html',
  styleUrls: ['./mention-picker.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MentionPickerComponent {
  readonly suggestions = input<readonly MentionSuggestion[]>([]);
  readonly userSelected = output<MentionSuggestion>();
}
