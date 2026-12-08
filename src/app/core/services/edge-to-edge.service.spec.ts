import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { EdgeToEdgeService } from './edge-to-edge.service';

type ServiceInternals = {
  getStatusBarStyle(): Style;
  applyStatusBarOverlay(): Promise<void>;
  applyStatusBarStyle(): Promise<void>;
  applyEdgeToEdge(enabled: boolean): Promise<void>;
  applyNavigationBarColor(): Promise<void>;
  runSafely(operation: string, action: () => Promise<void>): Promise<void>;
};

const internals = (service: EdgeToEdgeService): ServiceInternals =>
  service as unknown as ServiceInternals;

describe('EdgeToEdgeService status bar theme', () => {
  const DARK_CLASS = 'ion-palette-dark';
  let warn: jasmine.Spy;

  // Capacitor plugin objects are proxies: spying on their methods does not
  // replace the function the proxy returns. Stub the service's own plugin
  // adapters instead, so the theme logic stays testable.
  const stubPluginCalls = (service: EdgeToEdgeService): void => {
    spyOn(internals(service), 'applyStatusBarOverlay').and.resolveTo();
    spyOn(internals(service), 'applyStatusBarStyle').and.resolveTo();
    spyOn(internals(service), 'applyEdgeToEdge').and.resolveTo();
    spyOn(internals(service), 'applyNavigationBarColor').and.resolveTo();
  };

  beforeEach(() => {
    document.documentElement.classList.remove(DARK_CLASS);
    spyOn(Capacitor, 'getPlatform').and.returnValue('android');
    warn = spyOn(console, 'warn');

    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    document.documentElement.classList.remove(DARK_CLASS);
  });

  it('uses light status bar icons when the resolved theme is dark', () => {
    document.documentElement.classList.add(DARK_CLASS);
    const service = TestBed.inject(EdgeToEdgeService);

    expect(internals(service).getStatusBarStyle()).toBe(Style.Light);
  });

  it('uses dark status bar icons when the resolved theme is light', () => {
    const service = TestBed.inject(EdgeToEdgeService);

    expect(internals(service).getStatusBarStyle()).toBe(Style.Dark);
  });

  it('initializes the system UI once and stays idempotent', async () => {
    const service = TestBed.inject(EdgeToEdgeService);
    stubPluginCalls(service);

    await service.initialize();
    await service.initialize();

    expect(internals(service).applyStatusBarOverlay).toHaveBeenCalledTimes(1);
    expect(internals(service).applyStatusBarStyle).toHaveBeenCalledTimes(1);
    expect(internals(service).applyEdgeToEdge).toHaveBeenCalledOnceWith(true);
    expect(internals(service).applyNavigationBarColor).toHaveBeenCalledTimes(1);
  });

  it('reapplies the status bar style from the current theme class', async () => {
    const service = TestBed.inject(EdgeToEdgeService);
    const applyStyle = spyOn(
      internals(service),
      'applyStatusBarStyle'
    ).and.resolveTo();

    await service.updateStyleFromTheme();

    expect(applyStyle).toHaveBeenCalledTimes(1);
  });

  it('warns instead of throwing when a plugin call fails', async () => {
    const service = TestBed.inject(EdgeToEdgeService);
    const error = new Error('plugin unavailable');

    await internals(service).runSafely('StatusBar.setStyle()', async () => {
      throw error;
    });

    expect(warn).toHaveBeenCalledWith('StatusBar.setStyle() failed:', error);
  });

  it('does nothing outside Android', async () => {
    (Capacitor.getPlatform as jasmine.Spy).and.returnValue('web');
    const service = TestBed.inject(EdgeToEdgeService);
    const applyStyle = spyOn(
      internals(service),
      'applyStatusBarStyle'
    ).and.resolveTo();

    await service.initialize();
    await service.updateStyleFromTheme();

    expect(applyStyle).not.toHaveBeenCalled();
  });
});
