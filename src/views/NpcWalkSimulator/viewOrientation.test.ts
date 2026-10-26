import { describe, expect, it } from 'vitest';
import { VIEW_TOP_STORAGE_KEY, loadViewTop, saveViewTop } from './viewOrientation';

function memoryStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
  };
}

describe('view orientation storage', () => {
  it('defaults to north at the top', () => {
    expect(loadViewTop(memoryStorage())).toBe('north');
    expect(loadViewTop(null)).toBe('north');
  });

  it('remembers the chosen direction', () => {
    const storage = memoryStorage();
    saveViewTop('east', storage);
    expect(loadViewTop(storage)).toBe('east');
  });

  it('ignores values it does not recognise', () => {
    expect(loadViewTop(memoryStorage({ [VIEW_TOP_STORAGE_KEY]: 'up' }))).toBe('north');
  });
});
