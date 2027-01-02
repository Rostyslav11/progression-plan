import { useState } from 'react';
import type { Band } from '@/shared/records';
import { formatNumber, freeSlug, parseAmount, toSlug } from '@/shared/text';
import { useServices } from '../services';
import { useTraining } from '../training';
import { DownIcon, PlusIcon, UpIcon } from '../ui/icons';
import { ScreenHead } from '../ui/screen-head';

const COLOURS = [
  { name: 'Light green', color: '#A6D98F' },
  { name: 'Light gray', color: '#CFCBC6' },
  { name: 'Yellow', color: '#E5BE4A' },
  { name: 'Red', color: '#D9583F' },
  { name: 'Blue', color: '#5F94EE' },
  { name: 'Purple', color: '#A78BDA' },
  { name: 'Green', color: '#3F8F5B' },
  { name: 'Black', color: '#0B0908' },
];

export function BandsScreen() {
  const { store } = useServices();
  const { bands, history } = useTraining();
  const [colour, setColour] = useState(COLOURS.find((item) => !bands.some((band) => band.color === item.color)) ?? COLOURS[0]!);
  const [kgText, setKgText] = useState('');
  const kg = parseAmount(kgText);

  const change = (edit: (list: Band[]) => Band[]) => void store.update('bands', 'app', (current) => ({ list: edit([...(current?.list ?? [])]) }));

  const move = (index: number, by: number) =>
    change((list) => {
      const [band] = list.splice(index, 1);
      if (band) list.splice(index + by, 0, band);
      return list;
    });

  function add() {
    change((list) => {
      const same = list.filter((band) => band.name.startsWith(colour.name)).length;
      const name = same > 0 ? `${colour.name} ${same + 1}` : colour.name;
      const id = freeSlug(toSlug(name), list.map((band) => band.id));
      return [...list, { id, name, color: colour.color, ...(kg !== null && { kg }) }];
    });
    setKgText('');
  }

  const usedIn = (band: Band) => [...history.values()].flat().filter((item) => item.sets.some((set) => set.band === band.id)).length;
  const details = (band: Band) => {
    const days = usedIn(band);
    const used = days === 0 ? 'Not used yet' : days === 1 ? 'Used on 1 day' : `Used on ${days} days`;
    return band.kg === undefined ? used : `${formatNumber(band.kg)} kg. ${used}`;
  };

  return (
    <main className="screen tall">
      <ScreenHead title="Your bands" fallback="/more" />
      <p>Lightest first. Moving to a lighter band counts as progress.</p>
      <ol className="group band-list">
        {bands.map((band, index) => (
          <li key={band.id}>
            <i aria-hidden="true" style={{ background: band.color }} />
            <span>
              <b>{band.name}</b>
              <small>{details(band)}</small>
            </span>
            {usedIn(band) === 0 && (
              <button type="button" className="text-button" aria-label={`Remove ${band.name}`} onClick={() => change((list) => list.filter((item) => item.id !== band.id))}>
                Remove
              </button>
            )}
            {index > 0 && (
              <button type="button" className="step-button" aria-label={`${band.name} is lighter`} onClick={() => move(index, -1)}>
                <UpIcon size={20} />
              </button>
            )}
            {index < bands.length - 1 && (
              <button type="button" className="step-button" aria-label={`${band.name} is stronger`} onClick={() => move(index, 1)}>
                <DownIcon size={20} />
              </button>
            )}
          </li>
        ))}
      </ol>
      <section>
        <div className="list-head">
          <h2>Add a band</h2>
          <small>{colour.name}</small>
        </div>
        <div role="group" aria-label="Colour" className="colours">
          {COLOURS.map((item) => (
            <button key={item.name} type="button" aria-label={item.name} aria-pressed={item === colour} onClick={() => setColour(item)}>
              <i aria-hidden="true" style={{ background: item.color }} />
            </button>
          ))}
        </div>
        <label className="field">
          <span>Kilograms, only if the band has a label</span>
          <input inputMode="decimal" enterKeyHint="done" value={kgText} onChange={(event) => setKgText(event.target.value)} />
        </label>
      </section>
      <button type="button" className="button push-down" onClick={add}>
        <PlusIcon size={22} />
        Add {colour.name.toLowerCase()} band
      </button>
    </main>
  );
}
