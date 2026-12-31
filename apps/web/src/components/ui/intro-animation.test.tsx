import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CountUp, INTRO_MS, IntroAnimation } from './intro-animation';

/** jsdom no tiene `matchMedia`: aquí decidimos si la persona permite movimiento. */
function allowMotion(matches: boolean) {
  vi.stubGlobal('matchMedia', () => ({ matches }));
}

const visible = () => screen.getByTestId('value').textContent;

function Value({ text }: { text: string }) {
  return (
    <span data-testid="value">
      <CountUp text={text} />
    </span>
  );
}

describe('CountUp', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame', 'performance'] });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('sube desde cero y el lector de pantalla solo tiene el valor final', () => {
    allowMotion(true);
    render(
      <IntroAnimation>
        <Value text="1.250 %" />
      </IntroAnimation>,
    );
    const value = screen.getByTestId('value');
    expect(value.querySelector('[aria-hidden]')?.textContent).toBe('0 %');
    expect(value.querySelector('.sr-only')?.textContent).toBe('1.250 %');
    act(() => vi.advanceTimersByTime(INTRO_MS * 2));
    expect(visible()).toBe('1.250 %');
  });

  it('después de la entrada, lo que cambia o aparece sale de una', () => {
    allowMotion(true);
    const { rerender } = render(
      <IntroAnimation>
        <Value text="80" />
      </IntroAnimation>,
    );
    act(() => vi.advanceTimersByTime(INTRO_MS * 2));
    rerender(
      <IntroAnimation>
        <Value key="otro" text="45" />
      </IntroAnimation>,
    );
    expect(visible()).toBe('45');
  });

  it.each(['menos de 5', '—'])('no anima "%s"', (text) => {
    allowMotion(true);
    render(
      <IntroAnimation>
        <Value text={text} />
      </IntroAnimation>,
    );
    expect(visible()).toBe(text);
  });

  it('con "reducir movimiento" muestra el final de una vez', () => {
    allowMotion(false);
    const { container } = render(
      <IntroAnimation>
        <Value text="80" />
      </IntroAnimation>,
    );
    expect(visible()).toBe('80');
    expect(container.querySelector('[data-intro]')).toBeNull();
  });
});
