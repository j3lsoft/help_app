import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { ExpandableTextComponent } from './expandable-text.component';

const LONG_TEXT =
  'Lorem ipsum dolor sit amet, consectetur adipiscing elit. ' +
  'Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. '.repeat(6);

describe('ExpandableTextComponent', () => {
  let fixture: ComponentFixture<ExpandableTextComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [ExpandableTextComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ExpandableTextComponent);
  }));

  it('should render short text without toggle', () => {
    fixture.componentRef.setInput('text', 'Hello world');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Hello world');
    expect(host.querySelector('.expandable-text__more')).toBeNull();
  });

  it('should preserve author line breaks', () => {
    fixture.componentRef.setInput('text', 'first line\nsecond line');
    fixture.detectChanges();

    const content = (fixture.nativeElement as HTMLElement).querySelector(
      '.expandable-text__content'
    ) as HTMLElement;
    expect(getComputedStyle(content).whiteSpace).toBe('pre-wrap');
  });

  it('should truncate long text with "Show more" marker', () => {
    fixture.componentRef.setInput('text', LONG_TEXT);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const more = host.querySelector('.expandable-text__more');
    expect(more?.textContent).toContain('Show more');
    expect(host.querySelector('.expandable-text__marker')).not.toBeNull();
    expect(host.textContent?.length ?? 0).toBeLessThan(LONG_TEXT.length);
  });

  it('should expand on click and remove the toggle (one-way)', () => {
    fixture.componentRef.setInput('text', LONG_TEXT);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('.expandable-text__more') as HTMLElement).click();
    fixture.detectChanges();

    expect(fixture.componentInstance.expanded()).toBeTrue();
    expect(host.querySelector('.expandable-text__more')).toBeNull();
    expect(host.querySelector('.expandable-text__marker')).toBeNull();
    expect(host.textContent).toContain(LONG_TEXT.slice(-20).trim().slice(0, 10));
  });

  it('should move focus to the text when expanded', () => {
    fixture.componentRef.setInput('text', LONG_TEXT);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    (host.querySelector('.expandable-text__more') as HTMLElement).click();
    fixture.detectChanges();

    const content = host.querySelector('.expandable-text__content') as HTMLElement;
    expect(document.activeElement).toBe(content);
  });

  it('should reset to collapsed when the input changes', () => {
    fixture.componentRef.setInput('text', LONG_TEXT);
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLElement>('.expandable-text__more')
      ?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.expanded()).toBeTrue();

    fixture.componentRef.setInput('text', `${LONG_TEXT} extra`);
    fixture.detectChanges();
    expect(fixture.componentInstance.expanded()).toBeFalse();
  });

  it('should render hashtags as tappable tokens and emit the tag', () => {
    let tapped = '';
    fixture.componentInstance.hashtagTap.subscribe((tag) => (tapped = tag));
    fixture.componentRef.setInput('text', 'hello #Travel and #niño!');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const tokens = host.querySelectorAll('.expandable-text__hashtag');
    expect(tokens.length).toBe(2);
    expect(tokens[0].textContent).toBe('#Travel');

    (tokens[1] as HTMLElement).click();
    expect(tapped).toBe('niño');
  });

  it('should render mentions as tappable tokens and emit the current username', () => {
    let tapped = '';
    fixture.componentInstance.mentionTap.subscribe((username) => (tapped = username));
    fixture.componentRef.setInput('text', 'Hola 😀 @ana y @ana');
    fixture.componentRef.setInput('mentions', [
      { userId: 'u2', username: 'ana', startOffset: 8, endOffset: 12 },
      { userId: 'u2', username: 'ana', startOffset: 15, endOffset: 19 },
    ]);
    fixture.detectChanges();

    const tokens = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.expandable-text__mention'
    );
    expect(tokens.length).toBe(2);
    expect(tokens[0].textContent).toBe('@ana');

    (tokens[1] as HTMLElement).click();
    expect(tapped).toBe('ana');
  });

  it('should leave unresolved @text as plain text', () => {
    fixture.componentRef.setInput('text', 'hola @unknown');
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.expandable-text__mention')
    ).toBeNull();
  });

  it('should keep a mention cut by the truncation as plain text', () => {
    fixture.componentRef.setInput('text', `${LONG_TEXT} @ana`);
    fixture.componentRef.setInput('mentions', [
      {
        userId: 'u2',
        username: 'ana',
        startOffset: LONG_TEXT.length + 1,
        endOffset: LONG_TEXT.length + 5,
      },
    ]);
    fixture.detectChanges();

    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.expandable-text__mention')
    ).toBeNull();
  });

  it('should keep a hashtag cut by the truncation as plain text', () => {
    fixture.componentRef.setInput('text', `${LONG_TEXT} #travel`);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const lastToken = host.querySelector('.expandable-text__hashtag');
    // The preview may end mid-token, so nothing trailing is linked.
    expect(lastToken).toBeNull();
    expect(host.querySelector('.expandable-text__more')).not.toBeNull();
  });
});
