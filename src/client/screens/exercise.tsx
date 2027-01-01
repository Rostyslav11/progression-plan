import { routeTo } from '@/shared/paths';
import { defaultGoal, draftSet } from '@/shared/target';
import { goalText } from '@/shared/words';
import { useQuery } from '../router';
import { settingOf, useDay, useTraining, useWorkout } from '../training';
import { ExerciseFigure } from '../ui/exercise-figure';
import { Facts } from '../ui/facts';
import { TargetMuscles, targetText } from '../ui/muscle-map';
import { Progression } from '../ui/progression';
import { RemoveButton } from '../ui/remove-button';
import { ScreenHead } from '../ui/screen-head';

/** One exercise of a coming day: what it asks for and where it is heading. There is nothing to log yet. */
export function ExerciseScreen() {
  const day = useDay();
  const id = useQuery('entry');
  const training = useTraining();
  const workout = useWorkout(day, training);
  const { session } = workout;
  const entry = session.entries.find((item) => item.id === id);
  const exercise = entry && training.exercises.get(entry.exercise);
  const home = routeTo('/', { day });
  if (!entry || !exercise) {
    return (
      <main className="screen tall">
        <ScreenHead title="Not here any more" fallback={home} />
        <p>This exercise is not part of the workout.</p>
      </main>
    );
  }
  const goal = entry.goal ?? defaultGoal(exercise);
  const setting = settingOf(training, session, entry, exercise);
  const machine = training.machines.find((item) => item.id === entry.machine);
  return (
    <main className="screen tall">
      <ScreenHead title={exercise.name} detail={targetText(exercise)} fallback={home} />
      <div className="demo" data-skill={exercise.skill}>
        <ExerciseFigure exercise={exercise} level={draftSet(setting).level} />
      </div>
      <Facts setting={setting} set={draftSet(setting)} goalLine={goalText(goal, exercise)} top={goal.to} today="That day" />
      {(machine || entry.note) && <p className="note soft">{[machine?.name, machine?.setup, entry.note].filter(Boolean).join('. ')}</p>}
      <Progression {...{ training, session, entry, exercise }} />
      <TargetMuscles exercise={exercise} />
      <RemoveButton {...{ workout, entry }} name={exercise.name} />
    </main>
  );
}
