import { useEffect, useState } from "react";

const RING_R = 52;
const RING_C = 2 * Math.PI * RING_R;
const COUNT_MS = 1600;

function trimNumber(n) {
  const digits = n >= 100 ? 0 : 1;
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}

// 1500 gives "1,500" + "years", 2000000 gives "2" + "million years", 1.2e9 gives "1.2" + "billion years".
function formatYears(years) {
  const n = Math.max(0, Math.round(Number(years) || 0));
  if (n >= 1e12) return { num: trimNumber(n / 1e12), unit: "trillion years" };
  if (n >= 1e9) return { num: trimNumber(n / 1e9), unit: "billion years" };
  if (n >= 1e6) return { num: trimNumber(n / 1e6), unit: "million years" };
  return { num: n.toLocaleString("en-US"), unit: n === 1 ? "year" : "years" };
}

function verdictFor(biodiversity) {
  if (biodiversity >= 70) return "Thriving. Life came roaring back.";
  if (biodiversity >= 30) return "Survived. But Earth will never be the same.";
  return "Near extinction. Only a handful held on.";
}

// 0 to 1 eased progress, restarted whenever `seed` changes.
function useCountUp(seed, delay = 500) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setT(1);
      return undefined;
    }
    setT(0);
    let frame = 0;
    let start = 0;
    const tick = (now) => {
      if (!start) start = now + delay;
      const p = Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      setT(1 - Math.pow(1 - p, 3));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [seed, delay]);
  return t;
}

export default function EndScreen({ result, scenario, onRestart = () => {} }) {
  const biodiversity = Math.max(0, Math.min(100, Math.round(Number(result?.score?.biodiversity) || 0)));
  const yearsSurvived = Math.max(0, Number(result?.score?.yearsSurvived) || 0);
  const t = useCountUp(`${biodiversity}|${yearsSurvived}|${result?.headline ?? ""}`);

  if (!result) return null;

  const shownBio = Math.round(biodiversity * t);
  const years = formatYears(t >= 1 ? yearsSurvived : yearsSurvived * t);
  const finalYears = formatYears(yearsSurvived);
  const life = result.life || {};

  return (
    <section className="vg-ui vg-end" aria-label="Simulation result">
      <div className="vg-end__panel">
        {scenario?.title ? <p className="vg-end__kicker">{scenario.title}</p> : <span />}
        <h1 className="vg-end__headline">{result.headline}</h1>
        <p className="vg-end__verdict">{verdictFor(biodiversity)}</p>

        <div className="vg-end__scores">
          <div className="vg-score vg-score--ring" role="img" aria-label={`Biodiversity ${biodiversity}%`}>
            <div className="vg-ring">
              <svg viewBox="0 0 120 120" aria-hidden="true">
                <circle className="vg-ring__track" cx="60" cy="60" r={RING_R} />
                <circle
                  className="vg-ring__bar"
                  cx="60"
                  cy="60"
                  r={RING_R}
                  strokeDasharray={RING_C}
                  strokeDashoffset={RING_C * (1 - (biodiversity * t) / 100)}
                />
              </svg>
              <div className="vg-ring__num" aria-hidden="true">
                <b>{shownBio}</b>
                <span>%</span>
              </div>
            </div>
            <span className="vg-score__label">Biodiversity</span>
          </div>

          <div className="vg-score vg-score--years" role="img" aria-label={`Years survived: ${finalYears.num} ${finalYears.unit}`}>
            <span className="vg-score__label">Years survived</span>
            <div className="vg-years" aria-hidden="true">
              <b>{years.num}</b>
              <span>{years.unit}</span>
            </div>
          </div>
        </div>

        <div className="vg-life">
          <p className="vg-life__label">Life that adapted</p>
          <h2 className="vg-life__name">{life.name}</h2>
          <p className="vg-life__desc">{life.description}</p>
        </div>

        <div className="vg-end__actions">
          <button type="button" className="vg-simulate" onClick={onRestart}>
            Play again
            <kbd className="vg-key" aria-hidden="true">
              R
            </kbd>
          </button>
          <span className="vg-end__source">
            {result.source === "ai" ? "Story simulated by AI" : "From the backup archive"}
          </span>
        </div>
      </div>
    </section>
  );
}
