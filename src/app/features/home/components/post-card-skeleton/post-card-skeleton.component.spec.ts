import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PostCardSkeletonComponent } from './post-card-skeleton.component';

describe('PostCardSkeletonComponent', () => {
  let fixture: ComponentFixture<PostCardSkeletonComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PostCardSkeletonComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PostCardSkeletonComponent);
    fixture.detectChanges();
  });

  it('mirrors the post card structure and stays hidden from assistive tech', () => {
    const el = fixture.nativeElement as HTMLElement;
    const card = el.querySelector('.post-card-skeleton');

    expect(card).toBeTruthy();
    expect(card?.getAttribute('aria-hidden')).toBe('true');
    expect(el.querySelector('.post-card-skeleton__avatar')).toBeTruthy();
    expect(el.querySelector('.post-card-skeleton__media')).toBeTruthy();
    expect(el.querySelectorAll('.post-card-skeleton__pill').length).toBe(4);
  });
});
