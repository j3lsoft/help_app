import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
  ActivatedRoute,
  Navigation,
  ParamMap,
  Router,
} from '@angular/router';
import { map, Observable, of } from 'rxjs';
import { IonContent, IonText, NavController } from '@ionic/angular/standalone';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';
import { PostCommentsComponent } from '../../components/post-comments/post-comments.component';
import { CommentView } from '../../models/comment-view.model';

/**
 * Full-screen view of one comment's conversation: the comment heads the
 * page, its direct replies render beneath it, and every deeper level opens
 * another thread view through its own reply affordance — the tree lives in
 * the navigation stack, never in indent depth. The headed comment travels
 * in navigation state; a cold URL without it asks to open the Post (the
 * comments API has no single-comment read to rebuild it from).
 */
@Component({
  selector: 'app-comment-thread',
  templateUrl: './comment-thread.page.html',
  styleUrls: ['./comment-thread.page.scss'],
  imports: [BackHeaderComponent, PostCommentsComponent, IonContent, IonText],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommentThreadPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly navCtrl = inject(NavController);

  private readonly initialPostId =
    this.route.snapshot.paramMap.get('postId') ?? '';

  /**
   * Reactive route id, matching `PostDetailPage`: `snapshot` alone goes
   * stale when Angular reuses this component for in-app navigation to
   * another conversation.
   */
  private readonly routePostId = toSignal(
    (
      (this.route.paramMap as Observable<ParamMap> | undefined) ??
      of(this.route.snapshot.paramMap as ParamMap)
    ).pipe(map((params: ParamMap) => params.get('postId') ?? '')),
    { initialValue: this.initialPostId }
  );

  readonly postId = computed(() => this.routePostId() || this.initialPostId);

  /** The comment heading the conversation, carried in navigation state. */
  readonly threadRoot = signal<CommentView | null>(readNavigationComment(this.router));

  goBack(): void {
    this.navCtrl.back();
  }
}

/** Navigation state written by `PostCommentsComponent.openConversation`;
 * `history.state` covers reloads, which keep the state but drop the
 * in-flight navigation. */
function readNavigationComment(router: Router): CommentView | null {
  const state = (
    router.getCurrentNavigation() as Navigation | null
  )?.extras?.state as { comment?: CommentView } | undefined;
  return (
    state?.comment ?? (history.state?.comment as CommentView | undefined) ?? null
  );
}
