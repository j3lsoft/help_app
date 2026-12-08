import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ProfileHeaderComponent } from './profile-header.component';

describe('ProfileHeaderComponent', () => {
  let fixture: ComponentFixture<ProfileHeaderComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileHeaderComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfileHeaderComponent);
    fixture.componentRef.setInput('name', 'Ishan Khatri');
    fixture.componentRef.setInput('username', 'ishankhatri');
    fixture.componentRef.setInput('profileImage', '');
    fixture.componentRef.setInput('postsCount', 12);
    fixture.componentRef.setInput('followersCount', 4);
    fixture.componentRef.setInput('followingCount', 8);
    fixture.detectChanges();
  });

  it('renders the name and the three stats', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.profile-header__name')?.textContent).toContain(
      'Ishan Khatri'
    );
    expect(host.querySelectorAll('.profile-header__stat-item').length).toBe(3);
  });

  it('renders the handle with the follows-you badge inline', () => {
    fixture.componentRef.setInput('followsYou', true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const handle = host.querySelector('.profile-header__handle') as HTMLElement;
    expect(handle.textContent).toContain('@ishankhatri');
    expect(handle.querySelector('.profile-header__follows-badge')).not.toBeNull();
  });

  it('makes only followers and following interactive, as native buttons', () => {
    const host = fixture.nativeElement as HTMLElement;
    const items = host.querySelectorAll('.profile-header__stat-item');
    expect(items.length).toBe(3);
    expect(items[0].tagName).toBe('DIV');
    expect(items[1].tagName).toBe('BUTTON');
    expect(items[2].tagName).toBe('BUTTON');
    expect((items[0] as HTMLElement).hasAttribute('role')).toBeFalse();
    expect((items[1] as HTMLElement).getAttribute('type')).toBe('button');
  });

  it('emits followersClick and followingClick from the stat buttons', () => {
    const host = fixture.nativeElement as HTMLElement;
    let followers = 0;
    let following = 0;
    fixture.componentInstance.followersClick.subscribe(() => followers++);
    fixture.componentInstance.followingClick.subscribe(() => following++);

    (host.querySelectorAll('.profile-header__stat-item')[1] as HTMLButtonElement).click();
    (host.querySelectorAll('.profile-header__stat-item')[2] as HTMLButtonElement).click();

    expect(followers).toBe(1);
    expect(following).toBe(1);
  });

  it('labels the initials fallback as a profile image', () => {
    const host = fixture.nativeElement as HTMLElement;
    const initials = host.querySelector('.profile-header__initials') as HTMLElement;
    expect(initials.getAttribute('role')).toBe('img');
    expect(initials.getAttribute('aria-label')).toBe('Profile picture placeholder');
  });

  it('shows the show-more toggle only while the bio is clamped and overflowing', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.profile-header__bio-toggle')).toBeNull();

    fixture.componentRef.setInput('description', 'A bio that could overflow');
    fixture.detectChanges();
    fixture.componentInstance.bioOverflows.set(true);
    fixture.detectChanges();

    const toggle = host.querySelector(
      '.profile-header__bio-toggle'
    ) as HTMLButtonElement;
    expect(toggle).not.toBeNull();

    toggle.click();
    fixture.detectChanges();

    expect(host.querySelector('.profile-header__bio-toggle')).toBeNull();
    expect(fixture.componentInstance.bioExpanded()).toBeTrue();
  });

  it('renders the handle without a badge when the profile does not follow the viewer', () => {
    fixture.componentRef.setInput('followsYou', false);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.profile-header__handle')?.textContent).toContain(
      '@ishankhatri'
    );
    expect(host.querySelector('.profile-header__follows-badge')).toBeNull();
  });
});
