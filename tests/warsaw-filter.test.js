import { isWarsawOrRemote } from '../scrape.js';

describe('isWarsawOrRemote', () => {
  // ── Keep cases ────────────────────────────────────────────────
  test('keeps location "Warsaw"', () => {
    expect(isWarsawOrRemote({ location: 'Warsaw', type: 'onsite' })).toBe(true);
  });

  test('keeps location "Warszawa"', () => {
    expect(isWarsawOrRemote({ location: 'Warszawa', type: 'onsite' })).toBe(true);
  });

  test('keeps location "Warszawa, Poland"', () => {
    expect(isWarsawOrRemote({ location: 'Warszawa, Poland', type: 'hybrid' })).toBe(true);
  });

  test('keeps Gdańsk job with type "remote"', () => {
    expect(isWarsawOrRemote({ location: 'Gdańsk', type: 'remote' })).toBe(true);
  });

  test('keeps location containing "remote" regardless of type', () => {
    expect(isWarsawOrRemote({ location: 'Remote / Poland', type: 'onsite' })).toBe(true);
  });

  // ── Drop cases ────────────────────────────────────────────────
  test('drops Gdańsk job with type "full-time"', () => {
    expect(isWarsawOrRemote({ location: 'Gdańsk', type: 'full-time' })).toBe(false);
  });

  test('drops Wrocław job', () => {
    expect(isWarsawOrRemote({ location: 'Wrocław', type: 'onsite' })).toBe(false);
  });

  test('drops Kraków job', () => {
    expect(isWarsawOrRemote({ location: 'Kraków', type: 'hybrid' })).toBe(false);
  });

  test('drops empty location with non-remote type', () => {
    expect(isWarsawOrRemote({ location: '', type: 'onsite' })).toBe(false);
  });

  test('drops undefined location with non-remote type', () => {
    expect(isWarsawOrRemote({ type: 'hybrid' })).toBe(false);
  });

  test('drops job with no location and no type', () => {
    expect(isWarsawOrRemote({})).toBe(false);
  });
});
