import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { Keyboard, KeyboardInfo } from '@capacitor/keyboard';
import { LoggerService } from '@core/services/logger.service';
import {
  KeyboardInsetsService,
  keyboardAvailableHeight,
  keyboardInsetBottom,
} from './keyboard-insets.service';

describe('KeyboardInsetsService', () => {
  const root = document.documentElement;

  afterEach(() => {
    root.style.removeProperty('--keyboard-inset-bottom');
    root.style.removeProperty('--keyboard-available-height');
  });

  it('stays inert off Android', async () => {
    const service = TestBed.inject(KeyboardInsetsService);

    await service.initialize();

    expect(root.style.getPropertyValue('--keyboard-inset-bottom')).toBe('');
    expect(root.style.getPropertyValue('--keyboard-available-height')).toBe('');
  });

  it('does not inset when the WebView already resized for the keyboard', () => {
    expect(
      keyboardInsetBottom({
        restingLayoutHeight: 800,
        restingOverlap: 0,
        layoutHeight: 480,
        visualHeight: 480,
        keyboardHeight: 320,
      })
    ).toBe(0);
  });

  it('uses the uncovered visual overlap when the WebView did not resize', () => {
    expect(
      keyboardInsetBottom({
        restingLayoutHeight: 800,
        restingOverlap: 0,
        layoutHeight: 800,
        visualHeight: 490,
        keyboardHeight: 0,
      })
    ).toBe(310);
  });

  it('falls back to the plugin height when the viewport did not change', () => {
    expect(
      keyboardInsetBottom({
        restingLayoutHeight: 800,
        restingOverlap: 0,
        layoutHeight: 800,
        visualHeight: 800,
        keyboardHeight: 320,
      })
    ).toBe(320);
  });

  it('ignores the visual overlap that existed before the keyboard opened', () => {
    expect(
      keyboardInsetBottom({
        restingLayoutHeight: 800,
        restingOverlap: 24,
        layoutHeight: 800,
        visualHeight: 484,
        keyboardHeight: 0,
      })
    ).toBe(292);
  });

  it('compensates only the uncovered remainder after a partial resize', () => {
    expect(
      keyboardInsetBottom({
        restingLayoutHeight: 800,
        restingOverlap: 0,
        layoutHeight: 600,
        visualHeight: 480,
        keyboardHeight: 320,
      })
    ).toBe(120);
  });

  it('trusts the measured overlap over an inflated plugin height', () => {
    expect(
      keyboardInsetBottom({
        restingLayoutHeight: 800,
        restingOverlap: 0,
        layoutHeight: 800,
        visualHeight: 490,
        keyboardHeight: 400,
      })
    ).toBe(310);
  });

  it('leaves room for the composer when capping the suggestion panel', () => {
    expect(keyboardAvailableHeight(800, 320)).toBe(384);
    expect(keyboardAvailableHeight(400, 320)).toBe(96);
  });
});

describe('KeyboardInsetsService inset publication', () => {
  const root = document.documentElement;
  let logger: jasmine.SpyObj<LoggerService>;
  let originalInnerHeight: PropertyDescriptor | undefined;
  let originalVisualViewport: PropertyDescriptor | undefined;

  const viewport = (layout: number, visual: number): void => {
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: layout,
    });
    Object.defineProperty(window, 'visualViewport', {
      configurable: true,
      value: { height: visual },
    });
  };

  beforeEach(() => {
    originalInnerHeight = Object.getOwnPropertyDescriptor(window, 'innerHeight');
    originalVisualViewport = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    spyOn(Capacitor, 'getPlatform').and.returnValue('android');
    logger = jasmine.createSpyObj<LoggerService>('LoggerService', ['warn']);
    TestBed.configureTestingModule({
      providers: [{ provide: LoggerService, useValue: logger }],
    });
    viewport(800, 800);
  });

  afterEach(() => {
    // innerHeight is an own accessor on Window in Chrome: deleting it would
    // leave later specs with undefined instead of the real viewport.
    if (originalInnerHeight) {
      Object.defineProperty(window, 'innerHeight', originalInnerHeight);
    }
    if (originalVisualViewport) {
      Object.defineProperty(window, 'visualViewport', originalVisualViewport);
    }
    root.style.removeProperty('--keyboard-inset-bottom');
    root.style.removeProperty('--keyboard-available-height');
  });

  it('publishes the measured inset on show and clears it on hide', () => {
    const service = TestBed.inject(KeyboardInsetsService);

    service['onShow']({ keyboardHeight: 320 });

    expect(root.style.getPropertyValue('--keyboard-inset-bottom')).toBe('320px');
    expect(root.style.getPropertyValue('--keyboard-available-height')).toBe('384px');

    service['onHide']();

    expect(root.style.getPropertyValue('--keyboard-inset-bottom')).toBe('');
    expect(root.style.getPropertyValue('--keyboard-available-height')).toBe('');
  });

  it('reapplies the last known height on a native resize while open', () => {
    const service = TestBed.inject(KeyboardInsetsService);
    service['onShow']({ keyboardHeight: 320 });

    window.dispatchEvent(new Event('resize'));

    expect(root.style.getPropertyValue('--keyboard-inset-bottom')).toBe('320px');
  });

  it('logs a listener failure through LoggerService with context', async () => {
    const service = TestBed.inject(KeyboardInsetsService);

    await service.initialize();

    expect(logger.warn).toHaveBeenCalledWith(
      'Keyboard listeners failed',
      jasmine.objectContaining({
        context: 'KeyboardInsetsService',
        data: jasmine.objectContaining({ error: jasmine.stringMatching(/Keyboard/) }),
      })
    );
    expect(root.style.getPropertyValue('--keyboard-inset-bottom')).toBe('');
  });
});
