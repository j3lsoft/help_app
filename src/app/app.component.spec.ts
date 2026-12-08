import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { SplashScreen } from '@capacitor/splash-screen';
import { NavController, Platform } from '@ionic/angular';
import { EdgeToEdgeService } from './core/services/edge-to-edge.service';
import { KeyboardInsetsService } from './core/services/keyboard-insets.service';
import { ThemeService } from './core/services/theme.service';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  let keyboardInsets: jasmine.SpyObj<KeyboardInsetsService>;

  beforeEach(async () => {
    keyboardInsets = jasmine.createSpyObj<KeyboardInsetsService>(
      'KeyboardInsetsService',
      ['initialize']
    );
    keyboardInsets.initialize.and.returnValue(Promise.resolve());

    await TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        provideRouter([]),
        {
          provide: Platform,
          useValue: {
            ready: () => Promise.resolve(),
            backButton: {
              subscribeWithPriority: () => ({ unsubscribe: () => undefined }),
            },
          },
        },
        { provide: Location, useValue: { isCurrentPathEqualTo: () => false } },
        { provide: NavController, useValue: { back: () => undefined } },
        {
          provide: EdgeToEdgeService,
          useValue: {
            initialize: () => Promise.resolve(),
            updateStyleFromTheme: () => Promise.resolve(),
          },
        },
        { provide: KeyboardInsetsService, useValue: keyboardInsets },
        { provide: ThemeService, useValue: { initialize: () => Promise.resolve() } },
        { provide: SplashScreen, useValue: { hide: () => Promise.resolve() } },
      ],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(AppComponent);

    expect(fixture.componentInstance).toBeTruthy();
  });

  it('initializes the keyboard insets after the system UI', async () => {
    TestBed.createComponent(AppComponent);

    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(keyboardInsets.initialize).toHaveBeenCalledTimes(1);
  });
});
