import { useState } from 'react';
import { formatShort } from '@/shared/dates';
import { routeTo } from '@/shared/paths';
import type { Session } from '@/shared/records';
import { hasSets, isDeload, isSkipped } from '@/shared/workout';
import { useRecords, useToday } from '../services';
import { Choice } from '../ui/choice';
import { ChevronIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { ScreenHead } from '../ui/screen-head';

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'unsure', label: 'To check' },
] as const;

const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const monthOf = (session: Session) => monthFormat.format(Date.parse(`${session.day}T00:00:00Z`));
const unsureIn = (session: Session) => session.entries.filter((entry) => entry.unsure).length;

/** Every workout, newest first. "To check" holds the old lines that were hard to read. */
export function WorkoutsScreen() {
  const today = useToday();
  const sessions = useRecords('session');
  const [filter, setFilter] = useState<'all' | 'unsure'>('all');
  const sorted = sessions.filter((session) => hasSets(session) || (isSkipped(session) && session.day <= today)).sort((a, b) => b.day.localeCompare(a.day));
  const toCheck = sorted.filter((session) => unsureIn(session) > 0);
  const shown = filter === 'all' ? sorted : toCheck;
  const lines = toCheck.reduce((sum, session) => sum + unsureIn(session), 0);

  return (
    <main className="screen tall">
      <ScreenHead title="Past workouts" fallback="/more" />
      {lines > 0 && <Choice label="Show" options={FILTERS} value={filter} onChange={setFilter} />}
      {filter === 'unsure' && lines > 0 && <p>{lines === 1 ? '1 line needs' : `${lines} lines need`} a look. A line counts for your records once you settle it.</p>}
      {shown.length === 0 && <p className="empty">{filter === 'all' ? 'Your workouts will show up here' : 'Nothing left to check'}</p>}
      <ul className="list workouts">
        {shown.map((session, index) => {
          const month = monthOf(session);
          const before = shown[index - 1];
          return (
            <li key={session.id} data-first={!before || monthOf(before) !== month}>
              {(!before || monthOf(before) !== month) && <h2 className="month">{month}</h2>}
              <ScreenLink to={routeTo('/', { day: session.day })} className="row link-row">
                <span>
                  <b>{session.title}</b>
                  <small>
                    {[(session.estimated ? 'About ' : '') + formatShort(session.day), isSkipped(session) ? 'skipped' : `${session.entries.filter((entry) => entry.sets.length > 0).length} exercises`, isDeload(session) && !isSkipped(session) && 'deload'].filter(Boolean).join(', ')}
                  </small>
                </span>
                {unsureIn(session) > 0 && <small className="warn tag">{unsureIn(session)} to check</small>}
                <ChevronIcon size={18} />
              </ScreenLink>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
