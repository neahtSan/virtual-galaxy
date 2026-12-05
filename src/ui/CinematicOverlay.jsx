import { useEffect, useState } from "react";

// Keeps the last non-null value around for `ms` after it clears, so it can fade out.
function useLinger(value, ms = 500) {
  const [held, setHeld] = useState(value);
  useEffect(() => {
    if (value != null) {
      setHeld(value);
      return undefined;
    }
    const timer = setTimeout(() => setHeld(null), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return value != null ? value : held;
}

// Cross-fade stack. The current value is one layer; when it changes or clears,
// the old layer stays mounted (flagged `out`) for `ms` so it can fade away while
// the new one fades in. Nothing is ever removed in the same frame it is replaced.
function useLayers(value, key, ms) {
  const [layers, setLayers] = useState(() => (key != null ? [{ key, value, out: false }] : []));
  useEffect(() => {
    setLayers((prev) => {
      const next = prev.map((layer) => (layer.key === key ? { ...layer, out: false } : { ...layer, out: true }));
      if (key != null && !next.some((layer) => layer.key === key)) next.push({ key, value, out: false });
      return next;
    });
    const timer = setTimeout(() => setLayers((prev) => prev.filter((layer) => !layer.out)), ms);
    return () => clearTimeout(timer);
    // Keyed on `key` only: callers pass fresh object literals on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms]);
  return layers;
}

function PinGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        fillRule="evenodd"
        d="M12 22s-7-6.4-7-12a7 7 0 0 1 14 0c0 5.6-7 12-7 12zm0-9.3a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4z"
      />
    </svg>
  );
}

export default function CinematicOverlay({
  active = false,
  loadingText = null,
  headline = null,
  titleCard = null,
  subtitle = null,
}) {
  const cardKey = titleCard ? `${titleCard.year}|${titleCard.title}|${titleCard.place ?? ""}` : null;

  const shownLoading = useLinger(loadingText, 450);
  const headlines = useLayers(headline, headline || null, 650);
  const cards = useLayers(titleCard, cardKey, 400);
  const subtitles = useLayers(subtitle, subtitle || null, 400);

  return (
    <div className={`vg-ui vg-cine${active ? " is-active" : ""}`}>
      <div className="vg-cine__bar vg-cine__bar--top" aria-hidden="true" />
      <div className="vg-cine__bar vg-cine__bar--bottom" aria-hidden="true" />

      {cards.map((layer) => (
        <div key={layer.key} className={`vg-cine__card${layer.out ? " is-out" : ""}`} aria-hidden={layer.out || undefined}>
          <p className="vg-cine__year">{layer.value.year}</p>
          <h2 className="vg-cine__title">{layer.value.title}</h2>
          {layer.value.place ? (
            <p className="vg-cine__place">
              <PinGlyph />
              <span>{layer.value.place}</span>
            </p>
          ) : null}
        </div>
      ))}

      {headlines.map((layer) => (
        <h1 key={layer.key} className={`vg-cine__headline${layer.out ? " is-out" : ""}`} aria-hidden={layer.out || undefined}>
          {layer.value}
        </h1>
      ))}

      {shownLoading && (
        <div className={`vg-cine__loading${loadingText ? "" : " is-out"}`} role="status">
          <span className="vg-cine__loading-text">{shownLoading}</span>
          <span className="vg-cine__shimmer" aria-hidden="true" />
        </div>
      )}

      <div className="vg-cine__subs" aria-live="polite">
        {subtitles.map((layer) => (
          <p key={layer.key} className={`vg-cine__sub${layer.out ? " is-out" : ""}`} aria-hidden={layer.out || undefined}>
            {layer.value}
          </p>
        ))}
      </div>
    </div>
  );
}
