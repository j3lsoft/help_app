import { PendingEditHost, pendingEditGuard } from './pending-edit.guard';

describe('pendingEditGuard', () => {
  const route = null as never;
  const state = null as never;
  const nextState = null as never;

  it('allows leaving when the component has no pending edit contract', () => {
    const host = {} as PendingEditHost;

    expect(pendingEditGuard(host, route, state, nextState)).toBeTrue();
  });

  it('waits for the component confirmation before leaving', async () => {
    const confirmDiscardEdit = jasmine
      .createSpy('confirmDiscardEdit')
      .and.resolveTo(false);
    const host: PendingEditHost = { confirmDiscardEdit };

    const result = await pendingEditGuard(host, route, state, nextState);

    expect(confirmDiscardEdit).toHaveBeenCalled();
    expect(result).toBeFalse();
  });
});
