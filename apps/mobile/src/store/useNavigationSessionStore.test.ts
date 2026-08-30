import { describe, expect, it } from '@jest/globals';

import { useNavigationSessionStore } from './useNavigationSessionStore';

describe('useNavigationSessionStore', () => {
  it('starts idle and transitions through start/pause/stop', () => {
    expect(useNavigationSessionStore.getState().status).toBe('idle');

    useNavigationSessionStore.getState().start();
    expect(useNavigationSessionStore.getState().status).toBe('active');

    useNavigationSessionStore.getState().pause();
    expect(useNavigationSessionStore.getState().status).toBe('paused');

    useNavigationSessionStore.getState().stop();
    expect(useNavigationSessionStore.getState().status).toBe('idle');
  });
});
