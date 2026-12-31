import { formatLong } from '@/shared/dates';
import { useInstalled } from '../install';
import { useRecords, useToday } from '../services';
import { ChevronIcon, PhoneIcon, ScaleIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';

export function TodayScreen() {
  const today = useToday();
  const installed = useInstalled();
  const entry = useRecords('bodyweight').find((item) => item.day === today);
  const [weekday, ...date] = formatLong(today).split(' ');

  return (
    <main className="screen">
      <header className="top">
        <div>
          <h1>{weekday}</h1>
          <p>{date.join(' ')}</p>
        </div>
        <ScreenLink to="/progress" className="chip">
          <ScaleIcon size={20} />
          {entry ? `${entry.kg.toFixed(1)} kg` : 'Weigh in'}
        </ScreenLink>
      </header>
      <section className="card">
        <h2>Workouts come next</h2>
        <p>Your plan and your past sessions will show up here. Until then, you can already log your weight every day.</p>
      </section>
      {!installed && (
        <ScreenLink to="/install" className="row link-row">
          <PhoneIcon />
          <span>
            <b>Put it on your Home Screen</b>
            <small>Opens full screen, with its own icon</small>
          </span>
          <ChevronIcon size={20} />
        </ScreenLink>
      )}
    </main>
  );
}
