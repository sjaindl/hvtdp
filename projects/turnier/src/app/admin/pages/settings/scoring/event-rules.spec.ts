import { EventType } from '../../../../tournament/tournament.model';
import { withFixedFields } from './event-rules';

const type = (key: string, changes: Partial<EventType> = {}): EventType => ({
  key,
  label: key,
  icon: null,
  color: null,
  effect: 'none',
  stat: null,
  penaltyPoints: 3,
  ...changes,
});

describe('withFixedFields', () => {
  it('fixes the effect and the fair-play points of goals and own goals', () => {
    expect(withFixedFields(type('goal'))).toMatchObject({ effect: 'goal', penaltyPoints: 0 });
    expect(withFixedFields(type('ownGoal', { effect: 'goal' }))).toMatchObject({
      effect: 'ownGoal',
      penaltyPoints: 0,
    });
  });

  it('keeps cards off the result but leaves their fair-play points alone', () => {
    for (const key of ['yellow', 'blue', 'yellowRed', 'red']) {
      expect(withFixedFields(type(key, { effect: 'goal' }))).toMatchObject({
        effect: 'none',
        penaltyPoints: 3,
      });
    }
  });

  it('leaves types of one’s own unchanged', () => {
    const own = type('timeout', { effect: 'ownGoal' });
    expect(withFixedFields(own)).toEqual(own);
  });
});
