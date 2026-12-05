// Shared game constants. Imported by the client (via "@/game/data.js") and by server.mjs (relative path).
export const BUDGET = 10;

// Menus for the ground-level scene. The AI picks from these, the engine implements every value.
export const GROUND = {
  terrain: ["plains", "mountains", "coast", "canyon", "islands"],
  time: ["dawn", "day", "dusk", "night"],
  subject: ["none", "sauropod", "theropod", "mammoth", "bird_flock", "city", "ruins"],
  event: ["none", "meteor_miss", "meteor_impact", "no_moon", "big_sun", "aurora", "storm", "eruption"],
};

// Present-day Earth, the idle look.
export const DEFAULT_PLANET = {
  ocean: 0.7, ice: 0.12, vegetation: 0.55, desert: 0.2, clouds: 0.5, lava: 0, atmosphereColor: "#4da6ff",
};

// `intro` is the ground scene that plays while the simulation loads: the disaster itself, seen from the surface.
export const SCENARIOS = [
  {
    id: "moon", group: "future", title: "The Moon Vanishes", desc: "One night the Moon simply disappears from the sky.",
    prompt: "The Moon suddenly vanishes tonight",
    intro: { terrain: "coast", time: "night", subject: "city", event: "no_moon" },
  },
  {
    id: "asteroid", group: "future", title: "Giant Asteroid Impact", desc: "A mountain-sized rock is heading straight for Earth.",
    prompt: "A giant asteroid hits Earth today",
    intro: { terrain: "plains", time: "dusk", subject: "city", event: "meteor_impact" },
  },
  {
    id: "sun", group: "future", title: "The Sun Gets 10% Brighter", desc: "Sunlight grows harsher every day. Earth starts to bake.",
    prompt: "The Sun becomes 10% brighter",
    intro: { terrain: "canyon", time: "day", subject: "bird_flock", event: "big_sun" },
  },
  {
    id: "dino", group: "past", title: "The Asteroid Misses", desc: "66 million years ago the rock sails past. Are dinosaurs still here?",
    prompt: "Counterfactual past: the Chicxulub asteroid missed Earth 66 million years ago. Are the dinosaurs still here? The timeline runs from 66 million years ago up to today",
    intro: { terrain: "plains", time: "dusk", subject: "sauropod", event: "meteor_miss" },
  },
  {
    id: "noice", group: "past", title: "No Ice Age", desc: "The glaciers never came. What became of us?",
    prompt: "Counterfactual past: the Pleistocene ice ages never happened. The timeline runs from 2.6 million years ago up to today",
    intro: { terrain: "mountains", time: "dawn", subject: "mammoth", event: "none" },
  },
];

// Each knob ranges -3..+3, energy cost = |value|.
export const KNOBS = [
  { id: "temperature", label: "Temperature" },
  { id: "oxygen", label: "Oxygen" },
  { id: "seaLevel", label: "Sea Level" },
  { id: "atmosphere", label: "Atmosphere Thickness" },
];

// "zoom_place" flies the camera down to era.focus = { place, lat, lon } on the real map.
export const CAMERAS = ["wide", "zoom_pole", "zoom_equator", "moon", "zoom_place"];

export const VOICE = "en-GB-RyanNeural";
