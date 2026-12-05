import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { UserProfileFormData } from '../../models/profile-form.model';
import { EditProfileFormComponent } from './edit-profile-form.component';

const INITIAL_DATA: UserProfileFormData = {
  displayName: 'Martina Gómez',
  username: 'martina.gomez',
  bio: '',
};

describe('EditProfileFormComponent', () => {
  let component: EditProfileFormComponent;
  let fixture: ComponentFixture<EditProfileFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditProfileFormComponent],
      providers: [provideIonicAngular()],
    }).compileComponents();

    fixture = TestBed.createComponent(EditProfileFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('initialData', INITIAL_DATA);
    fixture.detectChanges();
  });

  for (const username of [
    'martina.gomez',
    'diego.fernandez',
    'lucia.romero',
  ]) {
    it(`keeps the dotted username ${username} valid`, () => {
      component.form.controls.username.setValue(username);

      expect(component.form.controls.username.valid).toBeTrue();
    });
  }

  it('rejects a username with consecutive dots', () => {
    component.form.controls.username.setValue('martina..gomez');

    expect(component.form.controls.username.invalid).toBeTrue();
  });
});
