import { hardSets, lastLike, recordLike, type Past } from '@/shared/history';
import type { LoggedSet } from '@/shared/records';
import { likeOf, stepOf, targetKg, type Setting } from '@/shared/target';
import { formatNumber } from '@/shared/text';
import { setsText, setText } from '@/shared/words';

export const asPast = ({ entry, day, gym }: Setting): Past => ({
  session: { id: day, day, title: '', entries: [], ...(gym && { gym }) },
  entry,
  sets: hardSets(entry.sets),
});

/** Record, last time and today, always for the level, band and machine on screen. */
type Props = {
  setting: Setting;
  set: LoggedSet;
  goalLine: string;
  top: number;
  /** What to call the day on screen. */
  today?: string;
};

export function Facts({ setting, set, goalLine, top, today = 'Today' }: Props) {
  const { exercise, past, weights } = setting;
  const like = likeOf(setting, set);
  const record = recordLike([asPast(setting), ...past], exercise, like, weights);
  const last = lastLike(past, exercise, like);
  const target = targetKg(setting);
  const isLift = exercise.measure === 'weight';
  return (
    <dl className="facts">
      <div>
        <dt>Record</dt>
        <dd>{record ? setText(record.set, exercise) : 'None yet'}</dd>
      </div>
      <div>
        <dt>Last time</dt>
        <dd>{last ? setsText(last.sets, exercise, set.kg) : 'Not logged'}</dd>
      </div>
      <div>
        <dt>{isLift && target.up ? `${today}, +${formatNumber(stepOf(exercise))} kg` : today}</dt>
        <dd>{isLift && target.kg !== undefined ? `${formatNumber(target.kg)} × ${formatNumber(top)}` : goalLine}</dd>
      </div>
    </dl>
  );
}
