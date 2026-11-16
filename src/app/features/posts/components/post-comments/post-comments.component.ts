import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import {
  AlertController,
  IonIcon,
  IonImg,
  IonSpinner,
  IonText,
  IonTextarea,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  chatbubbleOutline,
  closeOutline,
  send,
  trashOutline,
} from 'ionicons/icons';
import { AuthService } from '@features/auth/services/auth.service';
import { TimeAgoPipe } from '@shared/pipes/time-ago.pipe';
import { toAppError } from '@core/utils/app-error.utils';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { COMMENTS_ERROR_MAP } from '../../errors/comments-error.config';
import { CommentView } from '../../models/comment-view.model';
import { CommentsStore } from '../../services/comments.store';

/**
 * Inline comments of a Post, backed by the comments API. Roots load eagerly
 * (newest first); replies load one level at a time through each comment's
 * `replyCount`, oldest first. A removed comment with surviving replies
 * renders as a tombstone — no author, no body, not replyable — so the
 * conversation below it stays readable. Creates and deletes settle with the
 * server's authoritative answer (no optimistic comment).
 */
@Component({
  selector: 'app-post-comments',
  templateUrl: './post-comments.component.html',
  styleUrls: ['./post-comments.component.scss'],
  imports: [
    IonIcon,
    IonImg,
    IonSpinner,
    IonText,
    IonTextarea,
    TimeAgoPipe,
    NgTemplateOutlet,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCommentsComponent {
  private readonly auth = inject(AuthService);
  private readonly store = inject(CommentsStore);
  private readonly errorFacade = inject(ErrorFacade);
  private readonly alertController = inject(AlertController);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly postId = input.required<string>();

  readonly draft = signal('');
  /** Comment the composer is answering; `null` writes a root comment. */
  readonly replyTo = signal<CommentView | null>(null);
  /** Business failure of the last submission, projected onto the composer. */
  readonly composerError = signal<string | null>(null);

  readonly thread = computed(() => this.store.thread(this.postId()));
  readonly comments = computed(() => this.thread()?.roots.items ?? []);
  readonly rootsLoading = computed(() => !!this.thread()?.roots.loading);
  readonly count = computed(() => this.comments().length);
  readonly submitting = computed(() => !!this.thread()?.creating);
  readonly canSubmit = computed(
    () => this.draft().trim().length > 0 && !this.submitting()
  );
  readonly viewerName = computed(() => {
    const user = this.auth.currentUser();
    return user?.displayName || user?.username || 'You';
  });
  readonly viewerInitial = computed(() => {
    const name = this.viewerName().trim();
    return (name.charAt(0) || '•').toUpperCase();
  });
  readonly viewerAvatar = computed(
    () => this.auth.currentUser()?.avatarUrl || ''
  );

  /** Load failure of the roots, rendered inline with a retry action. */
  readonly commentsError = computed(() => {
    const error = this.thread()?.loadError;
    return error
      ? this.errorFacade.getMessage(error, COMMENTS_ERROR_MAP['comments-load'])
      : null;
  });

  private readonly commentInput =
    viewChild<ElementRef<HTMLElement>>('commentInput');

  constructor() {
    addIcons({ chatbubbleOutline, closeOutline, send, trashOutline });
    // A fresh Post starts a fresh composer and kicks the roots load off once.
    effect(() => {
      this.postId();
      this.draft.set('');
      this.replyTo.set(null);
      this.composerError.set(null);
      this.store.ensureRoots(this.postId());
    });
  }

  onDraftInput(event: Event): void {
    this.draft.set((event.target as { value?: string }).value ?? '');
  }

  /** Enter posts the comment; Shift+Enter keeps inserting a newline. */
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) {
      return;
    }
    event.preventDefault();
    void this.submit();
  }

  async submit(): Promise<void> {
    const text = this.draft().trim();
    const parent = this.replyTo();
    if (!text || this.submitting()) {
      return;
    }
    this.composerError.set(null);
    try {
      await this.store.createComment(
        this.postId(),
        text,
        parent ?? undefined
      );
      this.draft.set('');
      this.replyTo.set(null);
    } catch (error) {
      // Business failures project inline; technical ones already toasted at
      // the interceptor, and this composer keeps the last message.
      const appError = toAppError(error);
      this.composerError.set(
        this.errorFacade.getMessage(
          appError,
          COMMENTS_ERROR_MAP['comment-create']
        )
      );
      appError.handled = true;
    }
  }

  startReply(comment: CommentView): void {
    if (comment.isRemoved) {
      return; // Tombstones cannot receive replies.
    }
    this.replyTo.set(comment);
  }

  cancelReply(): void {
    this.replyTo.set(null);
  }

  retry(): void {
    this.store.loadRoots(this.postId());
  }

  loadReplies(comment: CommentView): void {
    this.store.loadReplies(this.postId(), comment);
  }

  loadMoreReplies(comment: CommentView): void {
    this.store.loadMoreReplies(this.postId(), comment);
  }

  repliesOf(comment: CommentView): CommentView[] {
    return this.store.repliesOf(this.postId(), comment.id);
  }

  repliesLoaded(comment: CommentView): boolean {
    return !!this.thread()?.replies[comment.id]?.loaded;
  }

  repliesLoading(comment: CommentView): boolean {
    return !!this.thread()?.replies[comment.id]?.loading;
  }

  hasMoreReplies(comment: CommentView): boolean {
    return !!this.thread()?.replies[comment.id]?.cursor;
  }

  isOwn(comment: CommentView): boolean {
    return !!comment.authorId && comment.authorId === this.auth.currentUser()?.id;
  }

  /** Confirmation first: a deleted comment never comes back, and one with
   * replies survives only as a tombstone for other people's words. */
  async askRemove(comment: CommentView): Promise<void> {
    if (!this.isOwn(comment) || this.submitting()) {
      return;
    }
    const alert = await this.alertController.create({
      header: 'Delete comment?',
      message:
        comment.replyCount > 0
          ? 'The replies to it will remain as placeholders. This cannot be undone.'
          : 'This cannot be undone.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => void this.remove(comment),
        },
      ],
    });
    await alert.present();
  }

  /**
   * Withdraws the Viewer's comment after `askRemove` confirmed it. Failures
   * surface through the error facade; the tree rolls back first.
   */
  async remove(comment: CommentView): Promise<void> {
    try {
      await this.store.removeComment(this.postId(), comment);
    } catch (error) {
      const appError = toAppError(error);
      this.errorFacade.handle(appError, COMMENTS_ERROR_MAP['comment-delete']);
    }
  }

  /** Brings the composer into view and focuses it (used by the Comments action). */
  focusInput(): void {
    const el = this.commentInput()?.nativeElement;
    if (!el) {
      return;
    }
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.focus();
  }

  /**
   * Scrolls the section into view without focusing the composer: the
   * `?comments=1` deep link lands the user here, and stealing focus on
   * navigation would pop the mobile keyboard without a gesture.
   */
  reveal(): void {
    this.elementRef.nativeElement.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }
}
