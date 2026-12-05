import { useCallback, useEffect, useRef, useState } from "react";
import { BUDGET, DEFAULT_PLANET, KNOBS, SCENARIOS } from "@/game/data.js";
import { FALLBACKS } from "@/game/fallbacks.js";
import { fetchNarration, playNarration, stopNarration } from "@/game/narration.js";
import { createEngine } from "@/scene/engine.js";
import CinematicOverlay from "@/ui/CinematicOverlay.jsx";
import EndScreen from "@/ui/EndScreen.jsx";
import SetupScreen from "@/ui/SetupScreen.jsx";

const ZERO_KNOBS = Object.fromEntries(KNOBS.map((k) => [k.id, 0]));
const spent = (values) => Object.values(values).reduce((sum, v) => sum + Math.abs(v), 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NO_OVERLAY = { active: false, loadingText: null, headline: null, titleCard: null, subtitle: null };

async function requestSimulation(scenario, knobs) {
  try {
    const res = await fetch("/api/simulate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario, knobs }),
      signal: AbortSignal.timeout(25000), // server already falls back at 20s
    });
    if (!res.ok) throw new Error(`simulate ${res.status}`);
    return await res.json();
  } catch (err) {
    console.warn("simulate failed, using local fallback", err);
    return { ...FALLBACKS[scenario], source: "fallback" };
  }
}

export default function App() {
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const runRef = useRef(0); // bumped on every start/restart; a stale sequence sees the change and stops

  const [phase, setPhase] = useState("setup"); // setup | playing | end
  const [scenarioId, setScenarioId] = useState(null);
  const [values, setValues] = useState(ZERO_KNOBS);
  const [overlay, setOverlay] = useState(NO_OVERLAY);
  const [result, setResult] = useState(null);

  useEffect(() => {
    const engine = createEngine(canvasRef.current);
    engineRef.current = engine;
    return () => engine.dispose();
  }, []);

  const changeKnob = useCallback((id, value) => {
    setValues((prev) => {
      const next = { ...prev, [id]: Math.max(-3, Math.min(3, Math.round(value))) };
      return spent(next) <= BUDGET ? next : prev;
    });
  }, []);

  const restart = useCallback(() => {
    runRef.current += 1;
    stopNarration();
    engineRef.current?.reset();
    setOverlay(NO_OVERLAY);
    setResult(null);
    setValues(ZERO_KNOBS);
    setScenarioId(null);
    setPhase("setup");
  }, []);

  const simulate = useCallback(
    async (demo = false) => {
      const id = scenarioId ?? (demo ? "asteroid" : null);
      if (!id || phase !== "setup") return;
      const run = ++runRef.current;
      const alive = () => runRef.current === run;
      const engine = engineRef.current;

      const scenario = SCENARIOS.find((sc) => sc.id === id);
      setScenarioId(id);
      setPhase("playing");
      setOverlay({ ...NO_OVERLAY, active: true, loadingText: "Simulating the future..." });

      // The disaster itself plays at ground level while we wait, so there is never dead air.
      const introPlanet = id === "noice" ? { ...DEFAULT_PLANET, ice: 0.02, ocean: 0.78 } : DEFAULT_PLANET;
      if (id === "moon") engine.setMoon(false, 3);
      if (id === "sun") engine.setSun(1.6, 3);
      engine.setPlanet(introPlanet, 2);
      engine.enterGround(scenario.intro, introPlanet, 2.5);

      const [sim] = await Promise.all([
        demo ? { ...FALLBACKS[id], source: "fallback" } : requestSimulation(id, values),
        sleep(9000), // long enough for the intro event (the meteor crossing the sky) to play out
      ]);
      if (!alive()) return;
      const audio = await Promise.all(sim.eras.map((era) => fetchNarration(era.narration)));
      if (!alive()) return;

      setOverlay({ ...NO_OVERLAY, active: true, headline: sim.headline });
      await sleep(3400);

      for (let i = 0; i < sim.eras.length; i++) {
        if (!alive()) return;
        const era = sim.eras[i];
        const zoomed = era.camera === "zoom_place" && era.focus;

        // Beat 1, short: rise to orbit, watch the globe change, fly to the place.
        engine.exitGround(1.5);
        engine.setCamera(zoomed ? "zoom_place" : era.camera === "zoom_place" ? "wide" : era.camera, 3, era.focus);
        engine.setMarker(zoomed ? era.focus : null);
        engine.setPlanet(era.planet, 2.5);
        setOverlay({
          ...NO_OVERLAY,
          active: true,
          titleCard: { year: era.year, title: era.title, place: era.focus?.place ?? null },
        });
        await sleep(4000);
        if (!alive()) return;

        // Beat 2, long: dive through the clouds and tell the story from the ground.
        if (era.ground) engine.enterGround(era.ground, era.planet, 2.5);
        await sleep(2600);
        if (!alive()) return;
        setOverlay((o) => ({ ...o, subtitle: era.narration }));
        await Promise.all([playNarration(audio[i], era.narration), sleep(8000)]);
        if (!alive()) return;
        setOverlay((o) => ({ ...o, subtitle: null }));
        await sleep(700);
      }
      if (!alive()) return;

      audio.forEach((url) => url && URL.revokeObjectURL(url));
      setResult(sim);
      setOverlay(NO_OVERLAY);
      engine.exitGround(2);
      engine.setMarker(null);
      engine.setCamera("idle", 3);
      setPhase("end");
    },
    [scenarioId, phase, values],
  );

  useEffect(() => {
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === "r") return restart();
      if (phase !== "setup") return;
      if (SCENARIOS[Number(key) - 1]) return setScenarioId(SCENARIOS[Number(key) - 1].id);
      if (key === "enter") {
        e.preventDefault(); // a focused button would otherwise fire a second click
        return simulate(false);
      }
      if (key === "d") return simulate(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, restart, simulate]);

  return (
    <>
      <canvas ref={canvasRef} className="stage" />
      {phase === "setup" && (
        <SetupScreen
          scenarios={SCENARIOS}
          scenarioId={scenarioId}
          onPickScenario={setScenarioId}
          knobs={KNOBS}
          values={values}
          onKnobChange={changeKnob}
          energyLeft={BUDGET - spent(values)}
          budget={BUDGET}
          onSimulate={() => simulate(false)}
        />
      )}
      <CinematicOverlay {...overlay} />
      {phase === "end" && result && (
        <EndScreen result={result} scenario={SCENARIOS.find((s) => s.id === scenarioId)} onRestart={restart} />
      )}
    </>
  );
}
