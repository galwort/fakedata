import { fakeAsync, tick } from '@angular/core/testing';
import { withTimeout } from './with-timeout';

describe('withTimeout', () => {
  it('returns the original result and preserves genuine errors', async () => {
    expect(await withTimeout(Promise.resolve(12))).toBe(12);
    const error = new Error('Unavailable');
    await expectAsync(withTimeout(Promise.reject(error))).toBeRejectedWith(error);
  });

  it('releases a stalled request and ignores a late response', fakeAsync(() => {
    let resolve!: (value: string) => void;
    let message = '';
    withTimeout(new Promise<string>(done => resolve = done), 50)
      .then(value => message = value, error => message = error.message);
    tick(49);
    expect(message).toBe('');
    tick(1);
    expect(message).toBe('Request timed out');
    resolve('late');
    tick();
    expect(message).toBe('Request timed out');
  }));
});
