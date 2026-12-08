import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { ProfileTab } from '../../models/profile-tab.model';
import { ProfileTabsComponent } from './profile-tabs.component';

describe('ProfileTabsComponent', () => {
  let component: ProfileTabsComponent;
  let fixture: ComponentFixture<ProfileTabsComponent>;

  beforeEach(waitForAsync(() => {
    TestBed.configureTestingModule({
      imports: [ProfileTabsComponent],
      providers: [provideIonicAngular()],
    }).compileComponents();

    fixture = TestBed.createComponent(ProfileTabsComponent);
    component = fixture.componentInstance;
  }));

  it('should emit the selected tab value on segment change', () => {
    fixture.componentRef.setInput('selectedTab', 'posts');
    fixture.detectChanges();

    let emitted: ProfileTab | undefined;
    component.tabChange.subscribe((tab) => (emitted = tab));

    component.onTabChange({
      detail: { value: 'media' },
    } as unknown as CustomEvent);

    expect(emitted).toBe('media');
  });

  it('shows the private Likes and Saved tabs only when asked', async () => {
    fixture.componentRef.setInput('selectedTab', 'posts');
    fixture.detectChanges();
    await fixture.whenStable();

    let segmentButtons = fixture.nativeElement.querySelectorAll(
      'ion-segment-button',
    );
    expect(segmentButtons.length).toBe(2);

    fixture.componentRef.setInput('showLikes', true);
    fixture.componentRef.setInput('showSaved', true);
    fixture.detectChanges();
    await fixture.whenStable();

    segmentButtons = fixture.nativeElement.querySelectorAll('ion-segment-button');
    expect(segmentButtons.length).toBe(4);
    const savedIcon = (segmentButtons[3] as HTMLElement).querySelector('ion-icon');
    expect((savedIcon as unknown as { name: string }).name).toBe('bookmark-outline');
  });

  it('names the segment group for assistive technology', () => {
    fixture.componentRef.setInput('selectedTab', 'posts');
    fixture.detectChanges();

    const segment = fixture.nativeElement.querySelector('ion-segment');
    expect(segment.getAttribute('aria-label')).toBe('Profile sections');
  });

  it('emits the Saved tab value on segment change', () => {
    fixture.componentRef.setInput('selectedTab', 'posts');
    fixture.detectChanges();

    let emitted: ProfileTab | undefined;
    component.tabChange.subscribe((tab) => (emitted = tab));

    component.onTabChange({
      detail: { value: 'saved' },
    } as unknown as CustomEvent);

    expect(emitted).toBe('saved');
  });
});
