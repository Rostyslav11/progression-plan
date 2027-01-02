import { useEffect, useState } from 'react';
import { MAX_ABOUT } from '@/shared/records';
import { reportText } from '@/shared/report';
import { LINK_MINUTES, LINK_OPENS, type LinkOpens } from '@/shared/report-link';
import { counted } from '@/shared/text';
import { clock } from '@/shared/words';
import { ApiError } from '../api';
import { copyText } from '../files';
import { cancelLink, checkLink, forgetLink, makeLink, readLink, type SavedLink } from '../report-link';
import { useRecords, useServices, useToday } from '../services';
import { useTraining } from '../training';
import { Choice } from '../ui/choice';
import { CopyIcon } from '../ui/icons';
import { ScreenHead } from '../ui/screen-head';
import { Switch } from '../ui/switch';

const PERIODS = [
  { value: '4', label: '4 weeks', weeks: 4 },
  { value: '12', label: '12 weeks', weeks: 12 },
  { value: 'all', label: 'All', weeks: null },
] as const;
type Period = (typeof PERIODS)[number]['value'];

const OPENS = LINK_OPENS.map((opens) => ({ value: String(opens), label: counted(opens, 'open') }));

const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : 'Something went wrong. Try again.');

/** Makes a report of the training and a link to it, for Claude. */
export function ReportScreen() {
  const [link, setLink] = useState(readLink);
  const [isOver, setOver] = useState(false);
  const isLive = link !== null;
  // Each of the three is a screen of its own, so it starts at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [isLive, isOver]);

  if (isOver) {
    return (
      <main className="screen tall">
        <ScreenHead title="This link is dead" fallback="/more" />
        <p>Nobody can open the report any more. What Claude has read stays in that chat until you delete the chat.</p>
        <button type="button" className="button" onClick={() => setOver(false)}>
          Make a new link
        </button>
      </main>
    );
  }
  if (!link) return <NewReport onLink={setLink} />;
  return (
    <LiveLink
      link={link}
      onChange={(next) => {
        setLink(next);
        if (!next) setOver(true);
      }}
    />
  );
}

function NewReport({ onLink }: { onLink: (link: SavedLink) => void }) {
  const { store } = useServices();
  const today = useToday();
  const training = useTraining();
  const goalKg = useRecords('settings')[0]?.goalKg ?? null;
  const [about, setAbout] = useState(useRecords('about')[0]?.text ?? '');
  const [period, setPeriod] = useState<Period>('12');
  const [bodyWeight, setBodyWeight] = useState(true);
  const [notes, setNotes] = useState(true);
  const [opens, setOpens] = useState<LinkOpens>(LINK_OPENS[0]);
  const [isBusy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  const { weeks, label } = PERIODS.find((item) => item.value === period)!;
  const build = () => reportText({ ...training, goalKg, about, today }, { weeks, bodyWeight, notes });

  async function create() {
    setBusy(true);
    setMessage(null);
    try {
      onLink(await makeLink({ text: build(), opens }, weeks === null ? 'All your training' : label));
    } catch (error) {
      setMessage({ text: messageOf(error), bad: true });
      setBusy(false);
    }
  }

  async function copy() {
    const isCopied = await copyText(build());
    setMessage(isCopied ? { text: 'Copied. Paste it into Claude with your question.' } : { text: 'This browser does not allow copying.', bad: true });
  }

  return (
    <main className="screen tall">
      <ScreenHead title="Report for Claude" fallback="/more" />
      <p className="soft">Claude sees this report only, never the app or your account.</p>
      <section aria-labelledby="period">
        <h2 id="period">Period</h2>
        <Choice label="Period" options={PERIODS} value={period} onChange={setPeriod} />
        {weeks === null && <p className="note soft">This is long. Claude may stop before the oldest workouts.</p>}
      </section>
      <section aria-labelledby="parts">
        <h2 id="parts">What goes in</h2>
        <div className="group">
          <div className="row">
            <span>
              <b>Every set, records and trends</b>
              <small>With your plan and sets per muscle</small>
            </span>
            <small>Always</small>
          </div>
          <Switch title="Body weight" detail="Weekly averages and your goal" isOn={bodyWeight} onChange={setBodyWeight} />
          <Switch title="Your notes" detail="Pain and comments" isOn={notes} onChange={setNotes} />
        </div>
      </section>
      <label className="field about">
        <span>What Claude should know</span>
        <textarea
          value={about}
          rows={3}
          maxLength={MAX_ABOUT}
          placeholder="Your goals and rules, for example: two hard sets, never more"
          onChange={(event) => {
            setAbout(event.target.value);
            void store.save('about', 'app', { text: event.target.value });
          }}
        />
      </label>
      <section aria-labelledby="opens">
        <h2 id="opens">The link stops after</h2>
        <Choice label="The link stops after" options={OPENS} value={String(opens)} onChange={(value) => setOpens(Number(value) as LinkOpens)} />
        <p className="note soft">Or after {LINK_MINUTES} minutes. Claude sometimes opens a page twice, so 3 is safer.</p>
      </section>
      {message && (
        <p role="status" className={message.bad ? 'warn' : undefined}>
          {message.text}
        </p>
      )}
      <button type="button" className="button" disabled={isBusy} onClick={() => void create()}>
        Create link
      </button>
      <button type="button" className="text-button" onClick={() => void copy()}>
        <CopyIcon size={20} />
        Copy the text without a link
      </button>
    </main>
  );
}

function LiveLink({ link, onChange }: { link: SavedLink; onChange: (link: SavedLink | null) => void }) {
  const [now, setNow] = useState(Date.now);
  const [copied, setCopied] = useState<boolean | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const secondsLeft = Math.max(0, Math.round((link.until - now) / 1000));

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      if (link.until > Date.now()) return;
      forgetLink();
      onChange(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [link, onChange]);

  // Claude opens it while this app is in the background, so ask again on the way back.
  useEffect(() => {
    let isGone = false;
    const check = async () => {
      if (document.visibilityState !== 'visible') return;
      const next = await checkLink(link);
      if (!isGone && next?.opensLeft !== link.opensLeft) onChange(next);
    };
    void check();
    document.addEventListener('visibilitychange', check);
    return () => {
      isGone = true;
      document.removeEventListener('visibilitychange', check);
    };
  }, [link, onChange]);

  async function cancel() {
    setProblem(null);
    try {
      await cancelLink();
      onChange(null);
    } catch (error) {
      setProblem(messageOf(error));
    }
  }

  return (
    <main className="screen tall live-link">
      <ScreenHead title="Your report link" detail={`${link.period}, ${counted(link.opensLeft, 'open')} left`} fallback="/more" />
      <p className="time-left">
        Stops working in
        <b role="timer">{clock(secondsLeft)}</b>
      </p>
      <p className="address">{link.url}</p>
      <button type="button" className="button" onClick={() => void copyText(link.url).then(setCopied)}>
        <CopyIcon size={22} />
        {copied ? 'Copied' : 'Copy link'}
      </button>
      {copied === false && (
        <p className="warn" role="alert">
          This browser does not allow copying. Hold the address above to copy it.
        </p>
      )}
      <section aria-labelledby="then">
        <h2 id="then">Then in Claude</h2>
        <ol className="numbered">
          <li>Open a new chat and paste the link.</li>
          <li>Ask your question, for example: What holds my planche back?</li>
        </ol>
      </section>
      {problem && (
        <p className="warn" role="alert">
          {problem}
        </p>
      )}
      <button type="button" className="button quiet push-down" onClick={() => void cancel()}>
        Cancel this link now
      </button>
    </main>
  );
}
