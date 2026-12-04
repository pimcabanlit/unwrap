import { STATIONS, StationIcon, TalaAtBench } from "../art/art.tsx";
import { useReducedMotion } from "../components/hooks.ts";
import { Link } from "../router.tsx";

/**
 * The workshop (placeholder). Phase 2, task 4 follows a real run here: Tala's bubble shows the run's
 * current_task and a station lights only from a real signal. With no run, nothing lights or moves forward.
 */
export function Workshop() {
  const still = useReducedMotion();
  return (
    <div className="scene mk-scene">
      <div className="mk-wrap gut">
        <div className="mk-top">
          <div className="tala-big"><TalaAtBench working={false} still={still} /></div>
          <div className="task-bubble" role="status">
            <span className="lab">The agent's current task</span>
            <span className="now">No gift on the bench yet.</span>
            <div className="meta"><span>A gift usually takes a few minutes</span></div>
          </div>
        </div>
        <section className="belt" aria-label="The workshop's stations. None has started.">
          <ol className="stations">
            {STATIONS.map((s) => (
              <li key={s.id} className="station"><div className="ic"><StationIcon id={s.id} /></div>{s.label}</li>
            ))}
          </ol>
        </section>
        <div className="btn-row">
          <Link href="/make" className="big-btn pink">Make a gift</Link>
        </div>
      </div>
    </div>
  );
}
