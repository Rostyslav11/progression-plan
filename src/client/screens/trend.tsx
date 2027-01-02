import { useMemo, useState } from 'react';
import { addDays, formatShortWithYear, formatWithYear, type Day } from '@/shared/dates';
import { routeTo } from '@/shared/paths';
import { bestPoint, cameAfter, heaviestSet, seriesOf, standingOf, type Flag, type Point, type Series } from '@/shared/progress';
import type { Exercise } from '@/shared/records';
import { daySetsText, fullSetText, setText, shapeText } from '@/shared/words';
import { useQuery } from '../router';
import { useToday } from '../services';
import { lastLevel, useTraining, type Training } from '../training';
import { Choice } from '../ui/choice';
import { DownIcon, EqualIcon, PlusIcon, UpIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { ExerciseFigure } from '../ui/exercise-figure';
import { TargetMuscles, targetText } from '../ui/muscle-map';
import { MoveUps, upsNow } from '../ui/progression';
import { ScreenHead } from '../ui/screen-head';
import { TrendChart } from '../ui/trend-chart';

const FLAGS: Record<Flag, string> = { up: 'Up', steady: 'Steady', stalled: 'Stalled', down: 'Down', new: 'New' };

const ICONS: Record<Flag, typeof UpIcon> = { up: UpIcon, steady: EqualIcon, stalled: EqualIcon, down: DownIcon, new: PlusIcon };

const QUARTER_DAYS = 91;
const RANGES = [
  { value: 'quarter', label: '3 months' },
  { value: 'all', label: 'All' },
] as const;

/** One exercise over time. */
export function TrendScreen() {
  const training = useTraining();
  const exercise = training.exercises.get(useQuery('exercise') ?? '');
  const past = exercise && training.history.get(exercise.id);
  if (!exercise || !past) {
    return (
      <main className="screen tall">
        <ScreenHead title={exercise?.name ?? 'Not here any more'} fallback="/progress" />
        <p>There are no sets to show.</p>
      </main>
    );
  }
  return <Trend key={exercise.id} {...{ training, exercise }} />;
}

function Trend({ training, exercise }: { training: Training; exercise: Exercise }) {
  const { history, exercises, weights, bands } = training;
  const past = history.get(exercise.id)!;
  const all = useMemo(() => seriesOf(past, exercise, exercises, weights), [past, exercise, exercises, weights]);
  const standing = standingOf(past, exercise, exercises, weights);
  const Flagged = ICONS[standing?.flag ?? 'new'];
  const [key, setKey] = useState<string | null>(null);
  const ups = upsNow(training, exercise, useToday());
  const series = all.find((item) => item.key === key) ?? all[0];

  return (
    <main className="screen tall">
      <ScreenHead
        title={exercise.name}
        detail={targetText(exercise)}
        fallback="/progress"
      />
      {standing && (
        <section className="hero" aria-label="Now">
          <div>
            <p>
              <Flagged size={18} weight={2.6} />
              {FLAGS[standing.flag]}
            </p>
            <b>{fullSetText(standing.set, exercise)}</b>
            <small>{standing.note}</small>
          </div>
          <ExerciseFigure exercise={exercise} level={lastLevel(training, exercise)} rounds={3} />
        </section>
      )}
      {all.length > 1 && (
        <div role="group" aria-label="Which way" className="ways">
          {all.map((item) => (
            <button key={item.key} type="button" className="chip" aria-pressed={item === series} onClick={() => setKey(item.key)}>
              {shapeText(item.shape, bands) || (exercise.levels ? 'Level not known' : 'Side not known')}
            </button>
          ))}
        </div>
      )}
      {series ? <SeriesView key={series.key} {...{ training, exercise, series }} /> : <p>None of these sets can be compared with each other.</p>}
      {ups.length > 0 && (
        <section data-skill={exercise.skill} aria-labelledby="next">
          <h2 id="next">What comes next</h2>
          <MoveUps ups={ups} />
        </section>
      )}
      <TargetMuscles exercise={exercise} />
    </main>
  );
}

type SeriesProps = { training: Training; exercise: Exercise; series: Series };

const valueOf = ({ best, score }: Point, exercise: Exercise) =>
  exercise.measure === 'weight' ? score : exercise.measure === 'hold' ? (best.seconds ?? 0) : (best.reps ?? 0);

function SeriesView({ training, exercise, series: { points } }: SeriesProps) {
  const today = useToday();
  const { plan, weights, exercises, sessions } = training;
  const lately = points.filter((point) => point.day > addDays(today, -QUARTER_DAYS));
  const [range, setRange] = useState<'quarter' | 'all'>(lately.length > 1 ? 'quarter' : 'all');
  const [picked, setPicked] = useState<Day | null>(null);
  const shown = range === 'quarter' ? lately : points;
  const point = shown.find((item) => item.day === picked) ?? shown.at(-1)!;
  const record = bestPoint(points)!;
  const isLift = exercise.measure === 'weight';
  const oneRep = (item: Point) => `${Math.round(item.score)} kg`;
  // A plan that was there from the first workout on is no change.
  const marks = plan && sessions.some((session) => session.day < plan.start) ? [{ day: plan.start, text: 'New plan' }] : [];
  const after = cameAfter(point, exercises);

  return (
    <>
      {lately.length > 1 && lately.length < points.length && <Choice label="How far back" options={RANGES} value={range} onChange={setRange} />}
      <section aria-labelledby="chart">
        <div className="card">
          <h2 id="chart">{isLift ? 'Estimated one-rep max, kg' : exercise.measure === 'hold' ? 'Longest hold, seconds' : 'Best set, reps'}</h2>
          <TrendChart
            points={shown.map((item) => ({ day: item.day, value: valueOf(item, exercise) }))}
            record={{ value: valueOf(record, exercise), label: `Record ${setText(record.best, exercise)}` }}
            marks={marks}
            picked={point.day}
            onPick={setPicked}
            today={today}
            summary={`${exercise.name} from ${formatWithYear(shown[0]!.day, today)} to ${formatWithYear(shown.at(-1)!.day, today)}. Latest ${fullSetText(shown.at(-1)!.best, exercise)}, record ${fullSetText(record.best, exercise)}.`}
          />
        </div>
        {isLift && exercise.bodyweight && (
          <p className="note soft">
            {weights.length > 0 ? 'With your body weight.' : 'This counts 75 kg of body weight. '}
            {weights.length === 0 && <ScreenLink to="/weight">Log yours</ScreenLink>}
          </p>
        )}
        {shown.some((item) => item.session.estimated) && <p className="note soft">Dates from your old log are a guess.</p>}
      </section>
      <section aria-live="polite">
        <h2>{formatWithYear(point.day, today)}</h2>
        <dl className="details">
          <div>
            <dt>Sets</dt>
            <dd>{daySetsText(point.sets, exercise)}</dd>
          </div>
          {isLift && (
            <div>
              <dt>One rep, estimated</dt>
              <dd>{oneRep(point)}</dd>
            </div>
          )}
          <div>
            <dt>Done after</dt>
            <dd>{after ?? 'Nothing, it came first'}</dd>
          </div>
        </dl>
        <ScreenLink to={routeTo('/', { day: point.day })} className="button quiet">
          Open this workout
        </ScreenLink>
      </section>
      <Records {...{ points, exercise, today }} />
    </>
  );
}

function Records({ points, exercise, today }: { points: readonly Point[]; exercise: Exercise; today: Day }) {
  const record = bestPoint(points)!;
  const heaviest = exercise.measure === 'weight' ? heaviestSet(points) : null;
  return (
    <section>
      <h2>Records</h2>
      <dl className="details">
        <div>
          <dt>Best set, {formatShortWithYear(record.day, today)}</dt>
          <dd>{fullSetText(record.best, exercise)}</dd>
        </div>
        {heaviest && heaviest.set.kg !== record.best.kg && (
          <div>
            <dt>Heaviest, {formatShortWithYear(heaviest.day, today)}</dt>
            <dd>{setText(heaviest.set, exercise)}</dd>
          </div>
        )}
      </dl>
    </section>
  );
}
