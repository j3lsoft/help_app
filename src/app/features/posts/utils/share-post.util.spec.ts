import { sharePostLink } from './share-post.util';

describe('sharePostLink', () => {
  const notification = {
    showSuccess: jasmine.createSpy('showSuccess'),
    showInfo: jasmine.createSpy('showInfo'),
  };

  afterEach(() => {
    notification.showSuccess.calls.reset();
    notification.showInfo.calls.reset();
    delete (navigator as unknown as { share?: unknown }).share;
    delete (navigator as unknown as { clipboard?: unknown }).clipboard;
  });

  it('shares through the Web Share API when available', async () => {
    const share = jasmine.createSpy('share').and.resolveTo(undefined);
    Object.defineProperty(navigator, 'share', {
      value: share,
      configurable: true,
    });

    await sharePostLink({
      url: 'https://app.example.com/post-detail/p1',
      title: 'Alicia',
      text: 'hello',
      notification,
    });

    expect(share).toHaveBeenCalledWith({
      title: 'Alicia',
      text: 'hello',
      url: 'https://app.example.com/post-detail/p1',
    });
    expect(notification.showSuccess).not.toHaveBeenCalled();
  });

  it('copies the link when only the clipboard is available', async () => {
    const writeText = jasmine.createSpy('writeText').and.resolveTo(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    await sharePostLink({
      url: 'https://app.example.com/post-detail/p1',
      notification,
    });

    expect(writeText).toHaveBeenCalledWith(
      'https://app.example.com/post-detail/p1'
    );
    expect(notification.showSuccess).toHaveBeenCalledWith('Link copied');
  });

  it('explains the missing capability otherwise', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });

    await sharePostLink({ url: 'https://app.example.com/post-detail/p1', notification });

    expect(notification.showInfo).toHaveBeenCalledWith(
      'Sharing is not available yet'
    );
  });

  it('stays silent when the share sheet is dismissed', async () => {
    Object.defineProperty(navigator, 'share', {
      value: jasmine.createSpy('share').and.rejectWith(new Error('dismissed')),
      configurable: true,
    });

    await sharePostLink({
      url: 'https://app.example.com/post-detail/p1',
      notification,
    });

    expect(notification.showSuccess).not.toHaveBeenCalled();
    expect(notification.showInfo).not.toHaveBeenCalled();
  });
});
