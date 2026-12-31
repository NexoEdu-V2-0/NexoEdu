import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COVERED_MS,
  isLoginSweepRunning,
  playLoginSweep,
  subscribeLoginSweep,
  SWEEP_MS,
} from './login-sweep';

function preferReducedMotion(reduced: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches: reduced }));
}

describe('playLoginSweep', () => {
  let unsubscribe = () => {};

  beforeEach(() => {
    vi.useFakeTimers();
    preferReducedMotion(false);
    document.body.innerHTML = '<main id="contenido" tabindex="-1"></main>';
  });

  afterEach(() => {
    unsubscribe();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('avisa cuando la pantalla está tapada y al terminar deja el foco en el contenido', async () => {
    unsubscribe = subscribeLoginSweep(() => {});
    const covered = vi.fn();
    void playLoginSweep().then(covered);
    expect(isLoginSweepRunning()).toBe(true);

    await vi.advanceTimersByTimeAsync(COVERED_MS - 1);
    expect(covered).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(covered).toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(SWEEP_MS - COVERED_MS);
    expect(isLoginSweepRunning()).toBe(false);
    expect(document.activeElement?.id).toBe('contenido');
  });

  it('con reducir movimiento entra de una, sin animar', async () => {
    preferReducedMotion(true);
    unsubscribe = subscribeLoginSweep(() => {});
    await playLoginSweep();
    expect(isLoginSweepRunning()).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(document.activeElement?.id).toBe('contenido');
  });
});
