import { useState } from 'react';
import { AREA_ORDER, AREAS, type Area } from '@/shared/areas';
import { addDays, formatLong, formatShort, isDay, type Day } from '@/shared/dates';
import { lastDayOf, lightId, plannedLightWeek, setsBetween, WEEK } from '@/shared/light';
import type { Light } from '@/shared/records';
import { counted, formatNumber, listText } from '@/shared/text';
import { weekAround } from '@/shared/workout';
import { answerLight } from '../light-days';
import { useQuery } from '../router';
import { useServices, useToday } from '../services';
import { useTraining, type Training } from '../training';
import { Choice } from '../ui/choice';
import { CheckIcon } from '../ui/icons';
import { ScreenHead } from '../ui/screen-head';

const LENGTHS = [
  { value: '1', label: 'One day' },
  { value: String(WEEK), label: 'One week' },
] as const;

const daysText = ({ from, days }: Pick<Light, 'from' | 'days'>) =>
  days === 1 ? formatLong(from) : `${formatShort(from)} to ${formatShort(lastDayOf({ from, days }))}`;

const areasText = (areas: readonly Area[]) =>
  areas.length === AREA_ORDER.length ? 'Everything' : listText(AREA_ORDER.filter((area) => areas.includes(area)).map((area) => AREAS[area]));

/** Which days are light, and a way to add some. */
export function LightScreen() {
  const { store } = useServices();
  const today = useToday();
  const training = useTraining();
  const [problem, setProblem] = useState(false);

  function answer(light: Light, isBack?: boolean) {
    setProblem(false);
    return answerLight(store, training, light, today, isBack).catch(() => setProblem(true));
  }

  return (
    <main className="screen tall">
      <ScreenHead title="Deload" fallback="/more" />
      <p className="soft">Half the sets, so that you recover and keep your strength. Keep the weight or go a bit lighter: it does not count as a drop. Holds go one level easier.</p>
      <Chosen {...{ training, today, answer }} />
      <NewLight {...{ training, today, answer }} />
      {problem && (
        <p className="warn" role="alert">
          This phone could not store it. Check that it has free space, then try again.
        </p>
      )}
    </main>
  );
}

type Props = { training: Training; today: Day; answer: (light: Light, isBack?: boolean) => Promise<void> };

/** What is light now or soon, and what the plan suggests. */
function Chosen({ training: { plan, answers }, today, answer }: Props) {
  const mine = answers.filter((item) => item.answer === 'light' && lastDayOf(item) >= today).sort((a, b) => a.from.localeCompare(b.from));
  const planned = plannedLightWeek(plan, today);
  const suggested: Light | null = planned && { from: planned.monday, days: WEEK, areas: [...AREA_ORDER], answer: 'light' };
  const isOpen = suggested !== null && !answers.some((item) => lightId(item) === lightId(suggested));
  if (mine.length === 0 && !isOpen) return null;
  return (
    <ul className="group" aria-label="Deload days">
      {mine.map((item) => (
        <li key={lightId(item)} className="row">
          <span>
            <b>{areasText(item.areas)}</b>
            <small>{daysText(item)}</small>
          </span>
          <button type="button" className="chip" aria-label={`Take back ${areasText(item.areas)}, ${daysText(item)}`} onClick={() => void answer(item, true)}>
            Take back
          </button>
        </li>
      ))}
      {isOpen && planned && (
        <li className="row">
          <span>
            <b>Week {planned.week} of your plan</b>
            <small>{daysText(suggested)}, a suggestion</small>
          </span>
          <button type="button" className="chip" onClick={() => void answer(suggested)}>
            Make it a deload
          </button>
        </li>
      )}
    </ul>
  );
}

function NewLight({ training, today, answer }: Props) {
  const asked = useQuery('areas')?.split(',') ?? [];
  const [areas, setAreas] = useState<Area[]>(() => {
    const known = AREA_ORDER.filter((area) => asked.includes(area));
    return known.length > 0 ? known : [...AREA_ORDER];
  });
  const [from, setFrom] = useState(today);
  const [days, setDays] = useState(String(WEEK));
  const light: Light = { from, days: Number(days), areas, answer: 'light' };
  const starts = [
    { value: today, label: 'Today' },
    { value: addDays(today, 1), label: 'Tomorrow' },
    { value: addDays(weekAround(today)[0]!, WEEK), label: 'Monday' },
  ];
  const sets = setsBetween(training, light);
  const isThere = training.answers.some((item) => lightId(item) === lightId(light) && item.days >= light.days);

  return (
    <section className="new-light" aria-labelledby="new-light">
      <h2 id="new-light">Plan a deload</h2>
      <h3>What</h3>
      <div role="group" aria-label="What" className="light-areas">
        {AREA_ORDER.map((area) => (
          <button
            key={area}
            type="button"
            className="chip"
            aria-pressed={areas.includes(area)}
            onClick={() => setAreas(areas.includes(area) ? areas.filter((item) => item !== area) : AREA_ORDER.filter((item) => item === area || areas.includes(item)))}
          >
            {areas.includes(area) && <CheckIcon size={16} weight={2.6} />}
            {AREAS[area]}
          </button>
        ))}
      </div>
      <h3>How long</h3>
      <Choice label="How long" options={LENGTHS} value={days as '1' | '7'} onChange={setDays} />
      <h3>From</h3>
      <Choice label="From" options={starts.filter((item, index) => starts.findIndex((other) => other.value === item.value) === index)} value={from} onChange={setFrom} />
      <label className="field">
        <span>Or from another day</span>
        <input type="date" min={today} value={from} onChange={(event) => isDay(event.target.value) && event.target.value >= today && setFrom(event.target.value)} />
      </label>
      <p className="light-effect" role="status">
        {isThere ? (
          <b>These days are a deload already.</b>
        ) : (
          <>
            <b>{daysText(light)}</b>
            {areas.length === 0
              ? 'Choose what to go easy on.'
              : sets.full === 0
                ? 'Nothing planned there on these days.'
                : sets.light === sets.full
                  ? 'Already a deload here.'
                  : `${counted(Number(formatNumber(sets.light)), 'set')} in place of ${formatNumber(sets.full)}`}
          </>
        )}
      </p>
      <button type="button" className="button" disabled={areas.length === 0 || isThere} onClick={() => void answer(light)}>
        Make {days === '1' ? 'this day' : 'these days'} a deload
      </button>
    </section>
  );
}
