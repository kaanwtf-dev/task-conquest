import { describe, expect, it } from 'vitest';
import { fx } from '../../state/fx';
import { useTipMoment } from './Support';

describe('the tip card waits for a happy moment', () => {
  it('a boss slain or a level up makes one; a missed quest after it cancels it', () => {
    fx.emit({ type: 'bossDefeated', name: 'Mossbelly', index: 1, gold: 50 });
    expect(useTipMoment.getState().why).toBe('boss');
    fx.emit({ type: 'missed', title: 'Floss', gold: 10, misses: 1, total: 1, stakes: 'flexible' });
    expect(useTipMoment.getState().why).toBeNull();
    fx.emit({ type: 'levelUp', level: 5 });
    expect(useTipMoment.getState().why).toBe('level');
  });
});
