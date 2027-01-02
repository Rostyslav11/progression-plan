import { useState } from 'react';
import { allMachines } from '@/shared/machines';
import { routeTo } from '@/shared/paths';
import type { Machine } from '@/shared/records';
import { freeSlug, matches, toSlug } from '@/shared/text';
import { setMachine } from '@/shared/workout';
import { goBack, useQuery } from '../router';
import { useRecords, useServices } from '../services';
import { useDay, useTraining, useWorkout } from '../training';
import { Choice } from '../ui/choice';
import { CheckIcon, PlusIcon, SearchIcon } from '../ui/icons';
import { ScreenHead } from '../ui/screen-head';

const LISTS = [
  { value: 'mine', label: 'At my gym' },
  { value: 'all', label: 'All machines' },
] as const;

/** Picks the machine for one exercise, or keeps the list of the gym when opened from More. */
export function MachinesScreen() {
  const { store } = useServices();
  const day = useDay();
  const id = useQuery('entry');
  const training = useTraining();
  const { session, update } = useWorkout(day, training);
  const own = useRecords('machine');
  const entry = session.entries.find((item) => item.id === id);
  const back = entry ? routeTo('/log', { day, entry: entry.id }) : '/more';

  const [list, setList] = useState<'mine' | 'all'>(own.some((machine) => machine.mine) ? 'mine' : 'all');
  const [text, setText] = useState('');
  const [pickedId, setPickedId] = useState(entry?.machine ?? null);

  const machines = allMachines(own);
  const picked = machines.find((machine) => machine.id === pickedId);
  const rows = machines
    .filter((machine) => (list === 'all' || machine.mine) && matches(`${machine.line ?? ''} ${machine.name}`, text))
    .sort((a, b) => Number(b.mine) - Number(a.mine));
  const name = text.trim();

  const save = (machine: Machine) => store.save('machine', machine.id, machine);

  async function use(machine: Machine) {
    if (!machine.mine) await save({ ...machine, mine: true });
    if (entry) await update((latest) => setMachine(latest, entry.id, machine.id));
    goBack(back);
  }

  async function add() {
    const machine: Machine = { id: freeSlug(toSlug(name), machines.map((item) => item.id)), name, mine: true };
    await save(machine);
    setText('');
    setPickedId(machine.id);
  }

  return (
    <main className="screen tall">
      <ScreenHead title={entry ? 'Pick a machine' : 'Your machines'} fallback={back} />
      <label className="search">
        <SearchIcon size={20} />
        <input type="search" aria-label="Search machines" placeholder="Search Technogym machines" value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <Choice label="Which machines" options={LISTS} value={list} onChange={setList} />
      <ul className="group machines">
        {rows.map((machine) => (
          <li key={machine.id}>
            <button type="button" className="machine-name" aria-pressed={machine.id === pickedId} onClick={() => setPickedId(machine.id)}>
              <b>{machine.name}</b>
              <small>{[machine.line, machine.setup].filter(Boolean).join(', ') || 'Added by you'}</small>
            </button>
            {list === 'all' ? (
              <button
                type="button"
                className="chip"
                aria-pressed={machine.mine}
                aria-label={`At my gym: ${[machine.line, machine.name].filter(Boolean).join(' ')}`}
                onClick={() => void save({ ...machine, mine: !machine.mine })}
              >
                {machine.mine ? <CheckIcon size={18} weight={2.6} /> : <PlusIcon size={18} />}
                {machine.mine ? 'At my gym' : 'Add'}
              </button>
            ) : (
              machine.id === entry?.machine && <span className="badge">In use</span>
            )}
          </li>
        ))}
      </ul>
      {rows.length === 0 && <p>{list === 'mine' && !name ? 'Nothing here yet. Look under All machines.' : 'No machine with that name.'}</p>}
      {name.length > 1 && (
        <button type="button" className="button quiet" onClick={() => void add()}>
          <PlusIcon size={22} />
          Add “{name}”
        </button>
      )}
      {picked && (
        <footer className="log-foot push-down">
          <Setup key={picked.id} machine={picked} onSave={save} />
          {entry && (
            <button type="button" className="button" onClick={() => void use(picked)}>
              Use {picked.name}
            </button>
          )}
        </footer>
      )}
    </main>
  );
}

/** Seat and pads, kept as soon as the person leaves the field. */
function Setup({ machine, onSave }: { machine: Machine; onSave: (machine: Machine) => Promise<void> }) {
  const [text, setText] = useState(machine.setup ?? '');
  function keep() {
    const setup = text.trim();
    if (setup === (machine.setup ?? '')) return;
    const { setup: _old, ...rest } = machine;
    void _old;
    void onSave(setup ? { ...rest, setup } : rest);
  }
  return (
    <label className="field">
      <span>Your settings on {machine.name}</span>
      <input value={text} maxLength={200} placeholder="Seat 3, pad 5" enterKeyHint="done" onChange={(event) => setText(event.target.value)} onBlur={keep} />
    </label>
  );
}
