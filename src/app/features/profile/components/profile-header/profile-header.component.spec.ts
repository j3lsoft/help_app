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
