/** What part of a whole something is, as a ring that fills from the top. */
export function Ring({ share }: { share: number }) {
  return (
    <svg viewBox="0 0 52 52" width={52} height={52} aria-hidden="true" className="ring">
      <circle cx="26" cy="26" r="21" />
      {share > 0 && <circle cx="26" cy="26" r="21" pathLength={100} strokeDasharray={`${Math.round(share * 100)} 100`} transform="rotate(-90 26 26)" />}
    </svg>
  );
}
