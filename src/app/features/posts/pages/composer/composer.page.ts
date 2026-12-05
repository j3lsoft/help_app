import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  FormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent,
  IonIcon,
  IonModal,
  IonSpinner,
  IonText,
  IonTextarea,
  ViewWillLeave,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  cameraOutline,
  close,
  imageOutline,
} from 'ionicons/icons';
import {
  catchError,
  debounceTime,
  distinctUntilChanged,
  EMPTY,
  map,
  Subject,
  switchMap,
} from 'rxjs';
import { CameraService } from '@core/services/camera/camera.service';
import { LoggerService } from '@core/services/logger.service';
import { NotificationService } from '@core/services/notification.service';
import { MediaUpload } from '@core/services/media/upload/services/media-upload.service';
import { clearServerFieldErrors } from '@core/utils/server-validation-errors.utils';
import { handleInlineFormError } from '@core/utils/form-error-handler.utils';
import { AuthService } from '@features/auth/services/auth.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { FeedService } from '@features/home/services/feed.service';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';
import { MentionPickerComponent } from '@shared/components/mention-picker/mention-picker.component';
import { MentionHighlightComponent } from '@shared/components/mention-highlight/mention-highlight.component';
import { MentionSuggestion } from '@shared/models/mention.model';
import {
  HASHTAG_LIMIT,
  completeHashtagQuery,
  countHashtags,
  currentHashtagQuery,
} from '@shared/utils/hashtag.utils';
import {
  completeMention,
  currentMentionQuery,
  mentionSuggestions,
  readMentionQuery,
  restoreMentionFocus,
} from '@shared/utils/mention.utils';
import { ErrorFacade } from 'src/app/core/errors/facades/error.facade';
import { POST_ERROR_MAP } from '../../errors/post-error.config';
import { PostsApiService } from '../../services/posts-api.service';
import { DeviceGalleryService } from '../../services/device-gallery.service';
import { PostCreationService } from '../../services/post-creation.service';
import {
  PostPublishError,
  PostPublishService,
  PublishStage,
} from '../../services/post-publish.service';
import { toPostView } from '../../adapters/post-view.adapter';
import { PhotoEditorComponent } from '../../components/photo-editor/photo-editor.component';
import { MediaGridComponent } from '../../components/media-grid/media-grid.component';
export const CAPTION_MAX_LENGTH = 2200;

/** Counts Content the way the backend does: Unicode code points, not UTF-16. */
export function contentLengthValidator(
  control: AbstractControl
): ValidationErrors | null {
  const value = control.value as string | null | undefined;
  const actualLength = value ? [...value].length : 0;
  return actualLength > CAPTION_MAX_LENGTH
    ? {
        maxlength: {
          requiredLength: CAPTION_MAX_LENGTH,
          actualLength,
        },
      }
    : null;
}

@Component({
  selector: 'app-composer',
  templateUrl: './composer.page.html',
  styleUrls: ['./composer.page.scss'],
  imports: [
    BackHeaderComponent,
    IonContent,
    IonIcon,
    IonModal,
    IonSpinner,
    IonText,
    IonTextarea,
    MediaGridComponent,
    PhotoEditorComponent,
    MentionPickerComponent,
    MentionHighlightComponent,
    ReactiveFormsModule,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ComposerPage implements ViewWillLeave {
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly logger = inject(LoggerService);
  private readonly deviceGallery = inject(DeviceGalleryService);
  private readonly camera = inject(CameraService);
  private readonly mediaUpload = inject(MediaUpload);
  readonly postCreation = inject(PostCreationService);
  private readonly postPublish = inject(PostPublishService);
  private readonly postsApi = inject(PostsApiService);
  private readonly profileApi = inject(ProfileApiService);
  private readonly errorFacade = inject(ErrorFacade);
  private readonly notification = inject(NotificationService);
  private readonly auth = inject(AuthService);
  private readonly feed = inject(FeedService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly currentUser = this.auth.currentUser;
  readonly viewerAvatar = computed(() => this.auth.currentUser()?.avatarUrl ?? '');
  readonly viewerInitial = computed(() => {
    const user = this.auth.currentUser();
    const name = (user?.displayName || user?.username || '').trim();
    return (name.charAt(0) || '•').toUpperCase();
  });

  readonly isEditorOpen = signal(false);
  readonly isSelecting = signal(false);
  readonly isPublishing = signal(false);
  readonly publishStage = signal<PublishStage | null>(null);
  readonly uploadProgress = signal(0);
  /** Per-file life: progress 0..100 keyed by MediaItem.id. */
  readonly itemProgress = signal<Record<string, number>>({});
  /** Per-file stage keyed by MediaItem.id. */
  readonly itemStatus = signal<Record<string, 'baking' | 'uploading' | 'creating' | 'done'>>({});
  private publishedSuccessfully = false;

  /** Count of media items while publishing (text-only posts use 0 for overlay branch). */
  readonly publishingMediaCount = computed(() =>
    this.isPublishing() ? this.postCreation.mediaItems().length : 0
  );

  readonly form = this.fb.nonNullable.group({
    caption: ['', [contentLengthValidator]],
  });

  private readonly contentSignal = signal(this.form.getRawValue());
  /** Draft text for the inline mention highlighter. */
  readonly draftText = computed(() => this.contentSignal().caption);

  /** Tag completions for the `#partial` being typed at the end of the caption. */
  readonly hashtagSuggestions = signal<string[]>([]);
  readonly hashtagLimit = HASHTAG_LIMIT;
  readonly hashtagCount = computed(() =>
    countHashtags(this.contentSignal().caption)
  );
  readonly overHashtagLimit = computed(
    () => this.hashtagCount() > HASHTAG_LIMIT
  );

  /** Usernames matching the `@prefix` being typed at the caret. */
  readonly mentionSuggestions = signal<readonly MentionSuggestion[]>([]);

  private readonly hashtagQueryChange = new Subject<string | null>();
  private readonly mentionQueryChange = new Subject<string | null>();
  private mentionCaret: number | null = null;

  readonly canPublish = computed(() => {
    if (this.isPublishing()) {
      return false;
    }
    if (this.postCreation.hasMedia()) {
      return true;
    }
    const { caption } = this.contentSignal();
    return caption.trim().length > 0;
  });

  constructor() {
    addIcons({
      close,
      imageOutline,
      cameraOutline,
    });
    this.form.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        const { caption } = this.form.getRawValue();
        this.contentSignal.set(this.form.getRawValue());
        this.hashtagQueryChange.next(currentHashtagQuery(caption));
        this.mentionCaret = caption.length;
        this.mentionQueryChange.next(currentMentionQuery(caption));
      });

    // Ambient completions: a failed lookup clears the row instead of toasting.
    this.hashtagQueryChange
      .pipe(
        debounceTime(300),
        distinctUntilChanged(),
        switchMap((query) => {
          if (!query || query.length < 2) {
            this.hashtagSuggestions.set([]);
            return EMPTY;
          }
          return this.postsApi.getHashtagSuggestions(query).pipe(
            map((response) => response.items),
            catchError(() => {
              this.hashtagSuggestions.set([]);
              return EMPTY;
            })
          );
        }),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((items) => this.hashtagSuggestions.set(items));

    // A failed username lookup clears the picker instead of interrupting the
    // author; short prefixes are rejected before a request is sent.
    mentionSuggestions(this.mentionQueryChange, this.profileApi)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.mentionSuggestions.set(items));
  }

  /** Completes the trailing `#partial` with the picked tag. */
  applyHashtagSuggestion(tag: string): void {
    const { caption } = this.form.getRawValue();
    this.form.setValue({ caption: completeHashtagQuery(caption, tag) });
    this.hashtagSuggestions.set([]);
  }

  /** Tracks the caret so a mention can be completed in the middle of Content. */
  onCaptionInput(event: Event): void {
    const target = event.target as HTMLIonTextareaElement;
    const caption = target.value ?? '';
    readMentionQuery(target, caption, (query, caret) => {
      this.mentionCaret = caret;
      this.mentionQueryChange.next(query);
    });
  }

  /** Completes the `@partial` ending at the caret with the picked Username. */
  applyMentionSuggestion(user: MentionSuggestion): void {
    const { caption } = this.form.getRawValue();
    const completion = completeMention(
      caption,
      user.username,
      this.mentionCaret ?? undefined
    );
    this.form.setValue({ caption: completion.text });
    this.mentionSuggestions.set([]);
    this.mentionCaret = completion.caret;
    this.mentionQueryChange.next(null);
    restoreMentionFocus(
      this.elementRef.nativeElement.querySelector('ion-textarea'),
      completion.caret,
      completion.text
    );
  }

  goHome(): void {
    if (this.isPublishing()) {
      return;
    }
    const items = this.postCreation.mediaItems();
    const pendingIds = items.map((i) => i.pendingMediaId).filter((id): id is string => Boolean(id));
    if (pendingIds.length > 0) {
      void this.discardPendingMedias(pendingIds);
    }
    this.clearComposerDraft();
    this.router.navigateByUrl('/tabs/home');
  }

  async pickFromGallery(): Promise<void> {
    if (this.isSelecting() || this.isPublishing() || !this.postCreation.canAddMedia()) {
      return;
    }
    this.isSelecting.set(true);
    try {
      const remaining = this.postCreation.remainingSlots();
      const selected = await this.deviceGallery.pickFromGallery(remaining);
      if (selected.length > 0) {
        this.postCreation.addImages(selected);
      }
    } catch (error) {
      this.logger.error('Photo selection from gallery failed', {
        context: 'ComposerPage',
        data: { message: String(error) },
      });
    } finally {
      this.isSelecting.set(false);
    }
  }

  async takePhoto(): Promise<void> {
    if (this.isSelecting() || this.isPublishing() || !this.postCreation.canAddMedia()) {
      return;
    }
    this.isSelecting.set(true);
    try {
      const result = await this.camera.takePhoto({ quality: 90 });
      if (result?.dataUrl) {
        this.postCreation.addImage({
          src: result.dataUrl,
          format: result.format ?? 'jpeg',
          origin: 'camera',
        });
      }
    } catch (error) {
      this.logger.error('Photo capture from camera failed', {
        context: 'ComposerPage',
        data: { message: String(error) },
      });
    } finally {
      this.isSelecting.set(false);
    }
  }

  openEditor(itemId: string): void {
    if (this.isPublishing()) {
      return;
    }
    this.postCreation.setActiveItem(itemId);
    this.isEditorOpen.set(true);
  }

  closeEditor(): void {
    this.isEditorOpen.set(false);
  }

  removeItem(itemId: string): void {
    if (this.isPublishing()) {
      return;
    }
    this.postCreation.removeItem(itemId);
  }

  onReorder(orderedIds: string[]): void {
    if (this.isPublishing()) {
      return;
    }
    this.postCreation.reorderItems(orderedIds);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    if (this.isPublishing()) {
      return;
    }
    const files = event.dataTransfer?.files;
    if (!files || files.length === 0 || !this.postCreation.canAddMedia()) {
      return;
    }
    const remaining = this.postCreation.remainingSlots();
    const items = this.deviceGallery.fromFiles(files, remaining);
    this.postCreation.addImages(items);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  async publish(): Promise<void> {
    clearServerFieldErrors(this.form);

    if (this.isPublishing()) {
      return;
    }
    const content = this.buildContent();
    const items = this.postCreation.mediaItems();
    const hasMedia = items.length > 0;
    if (!hasMedia && !content) {
      return;
    }

    this.isPublishing.set(true);
    this.uploadProgress.set(0);
    this.publishStage.set('baking');
    const initialProgress: Record<string, number> = {};
    const initialStatus: Record<string, 'baking' | 'uploading' | 'creating' | 'done'> = {};
    for (const item of items) {
      initialProgress[item.id] = item.pendingMediaId ? 100 : 0;
      initialStatus[item.id] = item.pendingMediaId ? 'done' : 'baking';
    }
    this.itemProgress.set(initialProgress);
    this.itemStatus.set(initialStatus);

    try {
      const result = await this.postPublish.publish({
        items: [...items],
        content,
        onStage: (stage) => {
          this.publishStage.set(stage);
          if (stage === 'baking') {
            this.itemStatus.update((prev) => {
              const next = { ...prev };
              for (const item of items) {
                if ((this.itemProgress()[item.id] ?? 0) < 100) next[item.id] = 'baking';
              }
              return next;
            });
          } else if (stage === 'creating') {
            this.itemStatus.update((prev) => {
              const next = { ...prev };
              for (const item of items) {
                next[item.id] = 'creating';
              }
              return next;
            });
          }
        },
        onUploadProgress: (percent) => this.uploadProgress.set(percent),
        onItemProgress: (_index, percent, itemId) => {
          this.itemProgress.update((prev) => ({ ...prev, [itemId]: percent }));
          this.itemStatus.update((prev) => ({
            ...prev,
            [itemId]: percent >= 100 ? 'done' : 'uploading',
          }));
        },
      });

      this.publishedSuccessfully = true;

      // Optimistic insert into feed
      this.feed.prependPost(
        toPostView(result.post, {
          author: this.auth.currentUser(),
          fallbackImageUrls: items.map((item) => item.image.src),
        }),
        result.post.authorId
      );

      this.postCreation.reset();
      await this.notification.showSuccess('Post published');
      await this.router.navigate(['/tabs/home'], { replaceUrl: true });
    } catch (error) {
      this.logger.error('Failed to publish post', {
        context: 'ComposerPage',
        data: { message: String(error) },
      });

      if (error instanceof PostPublishError && error.uploadedMediaIds) {
        // Save pending ids back on items
        items.forEach((item, idx) => {
          const uploadedId = error.uploadedMediaIds?.[idx];
          if (uploadedId) {
            this.postCreation.setItemPendingMediaId(item.id, uploadedId);
          }
        });
      }

      handleInlineFormError({
        error,
        form: this.form,
        config: POST_ERROR_MAP['publish'],
        facade: this.errorFacade,
      });
    } finally {
      this.isPublishing.set(false);
      this.publishStage.set(null);
    }
  }

  /** No draft persists after leaving the composer (except during active publish). */
  ionViewWillLeave(): void {
    if (this.isPublishing() || this.publishedSuccessfully) {
      return;
    }

    const items = this.postCreation.mediaItems();
    const pendingIds = items
      .map((i) => i.pendingMediaId)
      .filter((id): id is string => Boolean(id));

    if (pendingIds.length > 0) {
      void this.discardPendingMedias(pendingIds);
    }

    this.clearComposerDraft();
  }

  private clearComposerDraft(): void {
    this.form.reset({ caption: '' });
    this.contentSignal.set(this.form.getRawValue());
    this.postCreation.reset();
  }

  private async discardPendingMedias(mediaFileIds: string[]): Promise<void> {
    for (const id of mediaFileIds) {
      try {
        await this.mediaUpload.remove(id);
      } catch (error) {
        this.logger.warn('Could not clean up orphaned media', {
          context: 'ComposerPage',
          data: { mediaFileId: id, message: String(error) },
        });
      }
    }
  }

  private buildContent(): string | null {
    const caption = this.form.getRawValue().caption.trim();
    return caption.length > 0 ? caption : null;
  }
}