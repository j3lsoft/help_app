import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { BackHeaderComponent } from './back-header.component';

describe('BackHeaderComponent', () => {
  let fixture: ComponentFixture<BackHeaderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BackHeaderComponent],
      providers: [provideIonicAngular()],
    }).compileComponents();

    fixture = TestBed.createComponent(BackHeaderComponent);
    fixture.componentRef.setInput('title', 'Settings');
    fixture.detectChanges();
  });

  function backButton(): HTMLButtonElement {
    return fixture.nativeElement.querySelector(
      'button.back-header__back-button'
    ) as HTMLButtonElement;
  }

  it('renders the title and an accessible back button', () => {
    const button = backButton();

    expect(button).not.toBeNull();
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Go back');
    expect(fixture.nativeElement.textContent).toContain('Settings');

    const icon = button.querySelector('ion-icon');
    expect(icon).not.toBeNull();
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
  });

  it('keeps the back control in the keyboard tab order', () => {
    const button = backButton();

    expect(button.tagName).toBe('BUTTON');
    expect(button.tabIndex).toBe(0);
    expect(button.disabled).toBeFalse();
  });

  it('emits backClick when the button is activated', () => {
    let emitted = 0;
    fixture.componentInstance.backClick.subscribe(() => emitted++);

    backButton().click();

    expect(emitted).toBe(1);
  });
});
