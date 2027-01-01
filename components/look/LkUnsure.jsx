/** A loading screen while it is not known which look is on: grey lines that belong to neither. */
export default function LkUnsure() {
  return (
    <div className="lk-unsure" aria-busy="true">
      <div className="mx-auto max-w-xl space-y-4 px-4 pt-24 lg:max-w-6xl lg:px-6" aria-hidden="true">
        <span className="nb-sk block h-7 w-2/3" />
        <span className="nb-sk block h-4 w-1/2" />
        <span className="nb-sk block h-48" />
      </div>
    </div>
  );
}
