type Props = { title: string; detail: string; isOn: boolean; onChange: (isOn: boolean) => void };

/** A row that is on or off. The whole row is the target. */
export function Switch({ title, detail, isOn, onChange }: Props) {
  return (
    <button type="button" role="switch" aria-checked={isOn} className="row switch-row" onClick={() => onChange(!isOn)}>
      <span>
        <b>{title}</b>
        <small>{detail}</small>
      </span>
      <i aria-hidden="true" />
    </button>
  );
}
