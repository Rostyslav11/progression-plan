import { useState } from 'react';
import { localDay } from '@/shared/dates';
import type { RecordKind } from '@/shared/records';
import { compare, readFile, toFile, type Difference, type FileContent, type Item } from '@/shared/transfer';
import { giveFile } from '../files';
import { useServices } from '../services';
import { FileIcon, ShareIcon } from '../ui/icons';
import { ScreenLink } from '../ui/link';
import { ScreenHead } from '../ui/screen-head';

const NAMES: Partial<Record<RecordKind, [one: string, many: string]>> = {
  session: ['workout', 'workouts'],
  exercise: ['exercise', 'exercises'],
  machine: ['machine', 'machines'],
  bodyweight: ['weigh-in', 'weigh-ins'],
  plan: ['plan', 'plans'],
};

/** "3 workouts, 1 plan and other settings" */
function countText(items: readonly Item[]): string {
  const counts = new Map<RecordKind, number>();
  for (const { kind } of items) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  const known = Object.entries(NAMES).flatMap(([kind, [one, many]]) => {
    const count = counts.get(kind as RecordKind);
    return count ? [`${count} ${count === 1 ? one : many}`] : [];
  });
  const rest = items.some((item) => !NAMES[item.kind]) ? ['settings'] : [];
  return [...known, ...rest].join(', ');
}

type Loaded = { content: FileContent; difference: Difference };

/** Loading a file with training, and saving a copy of everything. */
export function DataScreen() {
  const { store } = useServices();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [isDone, setDone] = useState(false);

  async function open(file: File | undefined) {
    setLoaded(null);
    setMessage(null);
    setDone(false);
    if (!file) return;
    const content = readFile(await file.text());
    if (!content) setMessage({ text: 'This file is not from this app.', bad: true });
    else setLoaded({ content, difference: compare(content.items, (kind, id) => store.get(kind, id)) });
  }

  async function load({ difference }: Loaded) {
    try {
      await store.saveMany([...difference.added, ...difference.changed]);
      setLoaded(null);
      setDone(true);
      setMessage({ text: 'It is all in. It syncs by itself when there is a connection.' });
    } catch {
      setMessage({ text: 'This phone could not store it. Nothing was changed.', bad: true });
    }
  }

  async function saveCopy() {
    const today = localDay();
    const given = await giveFile(`progression-${today}.json`, toFile(store.all(), today));
    setMessage(given ? { text: 'Keep the file somewhere private. It holds all your training.' } : null);
  }

  const nothingNew = loaded && loaded.difference.added.length + loaded.difference.changed.length === 0;
  return (
    <main className="screen tall">
      <ScreenHead title="Your data" fallback="/more" />
      <section>
        <h2>Load a file</h2>
        <p>Brings in your plan and past workouts. Loading the same file twice adds nothing twice.</p>
        <label className="button quiet file-button">
          <FileIcon size={22} />
          Choose a file
          <input type="file" accept=".json,application/json" onChange={(event) => void open(event.target.files?.[0])} />
        </label>
        {loaded && (
          <div className="card">
            {nothingNew && <p>Everything in this file is already here.</p>}
            {loaded.difference.added.length > 0 && (
              <p>
                <b>New:</b> {countText(loaded.difference.added)}
              </p>
            )}
            {loaded.difference.changed.length > 0 && (
              <p>
                <b>Replaces what is here:</b> {countText(loaded.difference.changed)}
              </p>
            )}
            {loaded.content.refused.length > 0 && (
              <p className="warn">
                {loaded.content.refused.length} {loaded.content.refused.length === 1 ? 'part' : 'parts'} of the file cannot be read and will be left out.
              </p>
            )}
            {!nothingNew && (
              <button type="button" className="button" onClick={() => void load(loaded)}>
                Load it
              </button>
            )}
          </div>
        )}
      </section>
      {message && (
        <p role="status" className={message.bad ? 'warn' : undefined}>
          {message.text}
        </p>
      )}
      {isDone && (
        <ScreenLink to="/" className="button">
          See today
        </ScreenLink>
      )}
      <section>
        <h2>Save a copy</h2>
        <p>One file with everything, in case something goes wrong.</p>
        <button type="button" className="button quiet" onClick={() => void saveCopy()}>
          <ShareIcon size={22} />
          Save a copy
        </button>
      </section>
    </main>
  );
}
