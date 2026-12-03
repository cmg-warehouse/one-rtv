import { modeDef, modeOf, type ReturnMode } from '../domain/modes';
import type { Rtv } from '../domain/types';

/** The return mode as a numbered, colour-coded tag: the same colour on screens, labels and documents. */
export default function ModeTag({ mode, rtv, big }: { mode?: ReturnMode; rtv?: Rtv; big?: boolean }) {
  const m = mode ?? modeOf(rtv!);
  const d = modeDef(m);
  return (
    <span className={`mode-tag mode-${m.toLowerCase()}${big ? ' is-big' : ''}`} title={d.sub}>
      <span className="mode-no" aria-hidden="true">{d.no}</span>{d.name}
    </span>
  );
}
