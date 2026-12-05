const STEPS = [-3, -2, -1, 0, 1, 2, 3];
const MIN = -3;
const MAX = 3;

function signed(value) {
  if (value > 0) return `+${value}`;
  if (value < 0) return `−${Math.abs(value)}`;
  return "0";
}

// Enter belongs to the App ("simulate"); a focused control must not also fire on it.
function swallowEnter(event) {
  if (event.key === "Enter") event.preventDefault();
}

function MoonGlyph() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <mask id="vg-moon-cut">
        <rect width="48" height="48" fill="#fff" />
        <circle cx="30" cy="19" r="11.5" fill="#000" />
      </mask>
      <circle cx="24" cy="24" r="21" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1.5 5" strokeLinecap="round" opacity="0.6" />
      <circle cx="23" cy="25" r="13" fill="currentColor" mask="url(#vg-moon-cut)" />
    </svg>
  );
}

function AsteroidGlyph() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path d="M44 4 30 18M45 14 35 24M34 3 24 13" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity="0.6" />
      <path d="M9 27.5 14 19l9.5-2.5 8 4.5 2.5 9-4.5 9.5L19 43l-8-5z" fill="currentColor" />
      <circle cx="18.5" cy="28" r="2.6" fill="#0a0e16" opacity="0.55" />
      <circle cx="26.5" cy="34" r="1.7" fill="#0a0e16" opacity="0.55" />
    </svg>
  );
}

function SunGlyph() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="9" fill="currentColor" />
      <circle cx="24" cy="24" r="14.5" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
      <circle cx="24" cy="24" r="20.5" stroke="currentColor" strokeWidth="1.5" strokeDasharray="1.5 5" strokeLinecap="round" opacity="0.5" />
    </svg>
  );
}

// Three-toed track: the dinosaurs that kept walking.
function DinoGlyph() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <path
        fill="currentColor"
        d="M24 3c2.6 7 3.6 14 3 20 4-4 8-9 13-13-1 8-5 17-10 23-.5 5-2.5 10-6 12-3.5-2-5.5-7-6-12C13 27 9 18 8 10c5 4 9 9 13 13-.6-6 .4-13 3-20z"
      />
    </svg>
  );
}

// Snowflake, struck through: the ice age that never came.
function NoIceGlyph() {
  const arm = "M24 7v34M20 10.5l4 4 4-4M20 37.5l4-4 4 4";
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity="0.7">
        <path d={arm} />
        <path d={arm} transform="rotate(60 24 24)" />
        <path d={arm} transform="rotate(120 24 24)" />
      </g>
      <path d="M7 41 41 7" stroke="#0a0e16" strokeWidth="7" strokeLinecap="round" />
      <path d="M7 41 41 7" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
    </svg>
  );
}

// Neutral fallback for any scenario id without its own glyph.
function PlanetGlyph() {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <circle cx="24" cy="24" r="11" fill="currentColor" />
      <ellipse cx="24" cy="24" rx="21" ry="7" stroke="currentColor" strokeWidth="1.5" opacity="0.6" transform="rotate(-20 24 24)" />
    </svg>
  );
}

const GLYPHS = { moon: MoonGlyph, asteroid: AsteroidGlyph, sun: SunGlyph, dino: DinoGlyph, noice: NoIceGlyph };

// Cards are grouped by scenario.group; anything unrecognised lands in the first group.
const GROUPS = [
  { id: "future", label: "The Future" },
  { id: "past", label: "A Different Past" },
];

function Knob({ knob, value, energyLeft, locked, onChange }) {
  const canDown = !locked && value > MIN && (value > 0 || energyLeft > 0);
  const canUp = !locked && value < MAX && (value < 0 || energyLeft > 0);

  return (
    <div className="vg-knob" role="group" aria-label={knob.label}>
      <div className="vg-knob__head">
        <span className="vg-knob__label">{knob.label}</span>
        <output className={`vg-knob__value${value !== 0 ? " is-set" : ""}`} aria-live="polite">
          {signed(value)}
        </output>
      </div>
      <div className="vg-knob__row">
        <button
          type="button"
          className="vg-stepbtn"
          aria-label={`Decrease ${knob.label}`}
          disabled={!canDown}
          onKeyDown={swallowEnter}
          onClick={() => onChange(knob.id, value - 1)}
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5 12h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </button>
        <div className="vg-track" aria-hidden="true">
          {STEPS.map((step) => {
            const lit = (value > 0 && step > 0 && step <= value) || (value < 0 && step < 0 && step >= value);
            const cls = [
              "vg-seg",
              step === 0 ? "is-centre" : "",
              lit ? "is-lit" : "",
              step === value ? "is-current" : "",
            ]
              .filter(Boolean)
              .join(" ");
            return <span key={step} className={cls} />;
          })}
        </div>
        <button
          type="button"
          className="vg-stepbtn"
          aria-label={`Increase ${knob.label}`}
          disabled={!canUp}
          onKeyDown={swallowEnter}
          onClick={() => onChange(knob.id, value + 1)}
        >
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5 12h14M12 5v14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export default function SetupScreen({
  scenarios = [],
  scenarioId = null,
  onPickScenario = () => {},
  knobs = [],
  values = {},
  onKnobChange = () => {},
  energyLeft = 0,
  budget = 10,
  onSimulate = () => {},
}) {
  const picked = scenarioId != null;
  const left = Math.max(0, Math.min(budget, energyLeft));

  const indexed = scenarios.map((scenario, index) => ({ scenario, index }));
  const known = new Set(GROUPS.map((group) => group.id));
  const groupOf = (scenario) => (known.has(scenario.group) ? scenario.group : GROUPS[0].id);
  const groups = GROUPS.map((group) => ({
    label: group.label,
    items: indexed.filter((item) => groupOf(item.scenario) === group.id),
  })).filter((group) => group.items.length > 0);

  return (
    <section className="vg-ui vg-setup" aria-label="Simulation setup">
      <div className="vg-setup__left">
        <header>
          <h1 className="vg-title" lang="en">
            Earth: <em>What If?</em>
          </h1>
          <p className="vg-tagline">What if Earth's fate took a different turn?</p>
        </header>

        <div className={`vg-cards${picked ? " has-pick" : ""}`}>
          <h2 className="vg-step">
            <span className="vg-step__num">01</span>
            Draw a disaster
          </h2>
          {groups.map((group) => (
            <div key={group.label} className="vg-group" role="group" aria-label={group.label}>
              <p className="vg-group__label">{group.label}</p>
              <div className="vg-cards__list">
                {group.items.map(({ scenario, index }) => {
                  const Glyph = GLYPHS[scenario.id] || PlanetGlyph;
                  const selected = scenario.id === scenarioId;
                  return (
                    <button
                      key={scenario.id}
                      type="button"
                      className={`vg-card${selected ? " is-selected" : ""}`}
                      style={{ "--vg-i": index }}
                      aria-pressed={selected}
                                            onKeyDown={swallowEnter}
                      onClick={() => onPickScenario(scenario.id)}
                    >
                      <span className="vg-card__glyph">
                        <Glyph />
                      </span>
                      <span className="vg-card__body">
                        <span className="vg-card__title">{scenario.title}</span>
                        <span className="vg-card__desc">{scenario.desc}</span>
                      </span>
                      <kbd className="vg-key vg-card__key" aria-hidden="true">
                        {index + 1}
                      </kbd>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="vg-setup__right">
        <h2 className="vg-step">
          <span className="vg-step__num">02</span>
          Tune the planet
          {!picked && <span className="vg-step__note">Pick a card first</span>}
        </h2>
        <div className="vg-panel">
          <div className={`vg-energy${left === 0 ? " is-empty" : ""}`}>
            <div className="vg-energy__head">
              <span className="vg-energy__label">Energy</span>
              <span className="vg-energy__count" aria-live="polite">
                <strong>{left}</strong> left of {budget}
              </span>
            </div>
            <div className="vg-pips" aria-hidden="true">
              {Array.from({ length: budget }, (_, i) => (
                <span key={i} className={`vg-pip${i < left ? "" : " is-spent"}`} />
              ))}
            </div>
          </div>

          <div className={`vg-knobs${picked ? "" : " is-locked"}`}>
            {knobs.map((knob) => (
              <Knob
                key={knob.id}
                knob={knob}
                value={Number(values[knob.id]) || 0}
                energyLeft={left}
                locked={!picked}
                onChange={onKnobChange}
              />
            ))}
          </div>

          <button type="button" className="vg-simulate" disabled={!picked} onClick={onSimulate}>
            Simulate
            <kbd className="vg-key" aria-hidden="true">
              Enter
            </kbd>
          </button>
        </div>
      </div>

      <ul className="vg-hints" aria-label="Keyboard shortcuts">
        <li>
          <kbd className="vg-key">1-{Math.max(1, scenarios.length)}</kbd>
          <span>pick a card</span>
        </li>
        <li>
          <kbd className="vg-key">Enter</kbd>
          <span>simulate</span>
        </li>
        <li>
          <kbd className="vg-key">R</kbd>
          <span>restart</span>
        </li>
        <li>
          <kbd className="vg-key">D</kbd>
          <span>demo mode</span>
        </li>
      </ul>
    </section>
  );
}
