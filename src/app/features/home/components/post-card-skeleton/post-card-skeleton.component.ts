import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Layout-shaped placeholder for one `PostCardComponent`. Mirrors the card's
 * masthead, caption lines, 320px media block and action pills so the swap to
 * real content does not shift the layout. The shimmer technique mirrors
 * `ProfileSkeletonComponent` and `PostDetailPage`.
 */
@Component({
  selector: 'app-post-card-skeleton',
  templateUrl: './post-card-skeleton.component.html',
  styleUrls: ['./post-card-skeleton.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCardSkeletonComponent {}
