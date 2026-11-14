import { NotificationService } from '@core/services/notification.service';

/** Notification surface the share flow needs; keeps the helper injectable-free. */
interface ShareNotifications {
  showSuccess(message: string): void;
  showInfo(message: string): void;
}

export interface SharePostLinkParams {
  /** Absolute URL of what is being shared. */
  url: string;
  title?: string;
  text?: string;
  notification: Pick<NotificationService, 'showSuccess' | 'showInfo'>;
}

/**
 * Shares a link through the Web Share API when available, copying it to the
 * clipboard otherwise. Every caller passes its own URL: the detail shares its
 * current location, the card builds the Post's deep link.
 */
export async function sharePostLink({
  url,
  title,
  text,
  notification,
}: SharePostLinkParams): Promise<void> {
  try {
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ title, text, url });
      return;
    }
    if (
      typeof navigator !== 'undefined' &&
      navigator.clipboard?.writeText
    ) {
      await navigator.clipboard.writeText(url);
      await notification.showSuccess('Link copied');
      return;
    }
    await notification.showInfo('Sharing is not available yet');
  } catch {
    // The native share sheet was dismissed; nothing to report.
  }
}
