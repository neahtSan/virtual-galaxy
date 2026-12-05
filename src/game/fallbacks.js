// Hand-written results served when the AI call fails or times out.
// Plain ESM, no imports: used by both server.mjs and the browser.
// Every era has focus = { place, lat, lon }, a real location (camera "zoom_place" flies to it),
// and ground = { terrain, time, subject, event }, values from GROUND in data.js.
export const FALLBACKS = {
  moon: {
    headline: "Moonless Earth wobbles like a spinning top running down",
    eras: [
      {
        year: "+100 years",
        title: "Dark nights, quiet seas",
        narration:
          "The Bay of Fundy, once home to the world's highest tides, now laps like a bath. The city lights stay on, mostly because nobody can find the Moon.",
        camera: "moon",
        focus: { place: "Bay of Fundy", lat: 45, lon: -64.5 },
        ground: { terrain: "coast", time: "night", subject: "city", event: "no_moon" },
        planet: { ocean: 0.72, ice: 0.14, vegetation: 0.48, desert: 0.22, clouds: 0.55, lava: 0, atmosphereColor: "#3d7fd9" },
      },
      {
        year: "+1 million years",
        title: "The axis starts to stagger",
        narration:
          "With no Moon to steady it, Earth tilts to 45 degrees. Greenland's bare mountains roast all summer, then freeze solid. The birds have given up unpacking.",
        camera: "zoom_place",
        focus: { place: "Greenland", lat: 72, lon: -40 },
        ground: { terrain: "mountains", time: "day", subject: "bird_flock", event: "storm" },
        planet: { ocean: 0.78, ice: 0.03, vegetation: 0.2, desert: 0.5, clouds: 0.7, lava: 0.02, atmosphereColor: "#d9a35b" },
      },
      {
        year: "+50 million years",
        title: "Ice at the equator",
        narration:
          "The poles now face the Sun, so the ice has moved to the tropics. Dawn over the Amazon reveals a snowfield and some very woolly giants.",
        camera: "zoom_place",
        focus: { place: "Amazon Basin", lat: -3, lon: -60 },
        ground: { terrain: "plains", time: "dawn", subject: "mammoth", event: "none" },
        planet: { ocean: 0.6, ice: 0.45, vegetation: 0.25, desert: 0.3, clouds: 0.35, lava: 0, atmosphereColor: "#a8d8f0" },
      },
    ],
    life: {
      name: "Star-eyed Wanderer",
      description:
        "A migratory bird with enormous eyes for moonless nights. It steers by magnetic field and starlight, chasing seasons that refuse to stay in one place.",
    },
    score: { biodiversity: 46, yearsSurvived: 50000000 },
  },

  asteroid: {
    headline: "Impact winter: Earth goes dark, then slowly recovers",
    eras: [
      {
        year: "+1 year",
        title: "The sky catches fire",
        narration:
          "The rock strikes off the Yucatan, again. The crust splits, lava floods the coast and ash turns noon into midnight. Every plant on Earth stops work at once.",
        camera: "zoom_place",
        focus: { place: "Yucatan Peninsula", lat: 21, lon: -89 },
        ground: { terrain: "coast", time: "dusk", subject: "city", event: "meteor_impact" },
        planet: { ocean: 0.55, ice: 0.05, vegetation: 0.05, desert: 0.6, clouds: 0.95, lava: 0.8, atmosphereColor: "#7a1408" },
      },
      {
        year: "+1,000 years",
        title: "A winter without end",
        narration:
          "Dust still hangs overhead and snow lies deep on the ruins of Bangkok. The survivors are small, unfussy eaters and excellent diggers. Rather like our ancestors.",
        camera: "zoom_place",
        focus: { place: "Bangkok", lat: 13.75, lon: 100.5 },
        ground: { terrain: "plains", time: "night", subject: "ruins", event: "storm" },
        planet: { ocean: 0.6, ice: 0.6, vegetation: 0.12, desert: 0.35, clouds: 0.75, lava: 0.15, atmosphereColor: "#6b6e7a" },
      },
      {
        year: "+10 million years",
        title: "A new forest rules",
        narration:
          "The sky clears. Ferns arrive first, then forest, and the Amazon's river islands are greener than ever. Flocks wheel overhead, unaware this was once hell.",
        camera: "wide",
        focus: { place: "Amazon Basin", lat: -3, lon: -60 },
        ground: { terrain: "islands", time: "day", subject: "bird_flock", event: "none" },
        planet: { ocean: 0.68, ice: 0.1, vegetation: 0.75, desert: 0.12, clouds: 0.45, lava: 0, atmosphereColor: "#4fb8e8" },
      },
    ],
    life: {
      name: "Armoured Deep Mole",
      description:
        "A tiny mammal that burrowed below the heat and the cold, lived on fungus and dead roots, and slept for years until the sky reopened.",
    },
    score: { biodiversity: 38, yearsSurvived: 10000000 },
  },

  sun: {
    headline: "Ten percent more sunshine and the oceans start to simmer",
    eras: [
      {
        year: "+100 years",
        title: "The summer that stayed",
        narration:
          "Antarctica's mountains stand bare for the first time in thirty million years under a swollen Sun. Coastal cities drown, and sunscreen outprices gold.",
        camera: "zoom_place",
        focus: { place: "Antarctica", lat: -80, lon: 0 },
        ground: { terrain: "mountains", time: "day", subject: "bird_flock", event: "big_sun" },
        planet: { ocean: 0.8, ice: 0, vegetation: 0.4, desert: 0.45, clouds: 0.6, lava: 0, atmosphereColor: "#f0c04a" },
      },
      {
        year: "+10,000 years",
        title: "Earth becomes a steam room",
        narration:
          "Water vapour traps yet more heat and the equator is abandoned. The last great city squats on the Siberian plain beneath endless storms. Weather forecast: yes.",
        camera: "zoom_place",
        focus: { place: "Siberia", lat: 62, lon: 100 },
        ground: { terrain: "plains", time: "dusk", subject: "city", event: "storm" },
        planet: { ocean: 0.65, ice: 0, vegetation: 0.2, desert: 0.72, clouds: 0.95, lava: 0.05, atmosphereColor: "#e8813a" },
      },
      {
        year: "+5 million years",
        title: "The oceans leak into space",
        narration:
          "The Pacific has shrunk to salt pans at the bottom of a rust-red canyon, and volcanoes vent unopposed. Earth now resembles Venus. This is not a compliment.",
        camera: "wide",
        focus: { place: "Pacific Ocean", lat: 0, lon: -150 },
        ground: { terrain: "canyon", time: "day", subject: "none", event: "eruption" },
        planet: { ocean: 0.2, ice: 0, vegetation: 0.04, desert: 0.9, clouds: 0.3, lava: 0.25, atmosphereColor: "#c9552b" },
      },
    ],
    life: {
      name: "Deep Salt Microbe",
      description:
        "A heat-proof, salt-loving microbe that retreated into rock fractures kilometres down, drinking from minerals and living on chemistry instead of sunlight.",
    },
    score: { biodiversity: 14, yearsSurvived: 5000000 },
  },

  dino: {
    headline: "The asteroid misses and dinosaurs never hand over the planet",
    eras: [
      {
        year: "66 million years ago",
        title: "The rock that missed",
        narration:
          "At dusk a fireball streaks over the Yucatan plains and carries on into space. A sauropod glances up, then resumes eating. The world stays hot, green and iceless.",
        camera: "zoom_place",
        focus: { place: "Yucatan Peninsula", lat: 21, lon: -89 },
        ground: { terrain: "plains", time: "dusk", subject: "sauropod", event: "meteor_miss" },
        planet: { ocean: 0.82, ice: 0, vegetation: 0.8, desert: 0.1, clouds: 0.6, lava: 0.03, atmosphereColor: "#5fd0b0" },
      },
      {
        year: "30 million years ago",
        title: "Dinosaurs grow winter coats",
        narration:
          "Continents drift and cold currents ring Antarctica. Ice builds on the mountains, the giants fade, and small feathered hunters stalk the snow beneath the aurora.",
        camera: "zoom_place",
        focus: { place: "Antarctica", lat: -80, lon: 0 },
        ground: { terrain: "mountains", time: "night", subject: "theropod", event: "aurora" },
        planet: { ocean: 0.6, ice: 0.4, vegetation: 0.45, desert: 0.35, clouds: 0.3, lava: 0, atmosphereColor: "#9fc4e8" },
      },
      {
        year: "Today",
        title: "City of the feathered hunters",
        narration:
          "Dawn on the Gulf of Thailand, where a city of big-brained dinosaurs lines the coast. Traffic is as bad as ever, but the drivers have tails.",
        camera: "zoom_place",
        focus: { place: "Bangkok", lat: 13.75, lon: 100.5 },
        ground: { terrain: "coast", time: "dawn", subject: "city", event: "none" },
        planet: { ocean: 0.7, ice: 0.1, vegetation: 0.72, desert: 0.15, clouds: 0.5, lava: 0, atmosphereColor: "#4da6ff" },
      },
    ],
    life: {
      name: "Feathered Scholar",
      description:
        "A descendant of small troodontid hunters: big-brained, warm-blooded, feathered against the cold, with three-fingered hands for tools. Mammals remain mouse-sized and popular as pets.",
    },
    score: { biodiversity: 82, yearsSurvived: 66000000 },
  },

  noice: {
    headline: "Earth never froze, so humans never had to be clever",
    eras: [
      {
        year: "2.6 million years ago",
        title: "Greenland earns its name",
        narration:
          "The glaciers never arrive. Dawn lights forested Greenland mountains where mastodons and giant beavers wander. The world is warm, wet, and its seas stand tens of metres high.",
        camera: "zoom_place",
        focus: { place: "Greenland", lat: 72, lon: -40 },
        ground: { terrain: "mountains", time: "dawn", subject: "mammoth", event: "none" },
        planet: { ocean: 0.78, ice: 0.02, vegetation: 0.75, desert: 0.1, clouds: 0.6, lava: 0, atmosphereColor: "#58c9a0" },
      },
      {
        year: "1 million years ago",
        title: "The hot belt widens",
        narration:
          "Without ice ages to swing the rains, the Sahara never greens again. Dust storms scour its canyons, and our ancestors stay south with no pressing reason to invent anything.",
        camera: "zoom_place",
        focus: { place: "Sahara Desert", lat: 23, lon: 13 },
        ground: { terrain: "canyon", time: "day", subject: "bird_flock", event: "storm" },
        planet: { ocean: 0.8, ice: 0, vegetation: 0.4, desert: 0.5, clouds: 0.3, lava: 0, atmosphereColor: "#e0b060" },
      },
      {
        year: "Today",
        title: "Bangkok lies under the sea",
        narration:
          "With no ice to lock water away, the sea stands sixty metres higher. Thailand's central plain is a shallow bay of islands, and a small stilt town is humanity's capital.",
        camera: "zoom_place",
        focus: { place: "Bangkok", lat: 13.75, lon: 100.5 },
        ground: { terrain: "islands", time: "dusk", subject: "city", event: "none" },
        planet: { ocean: 0.9, ice: 0, vegetation: 0.65, desert: 0.25, clouds: 0.7, lava: 0, atmosphereColor: "#3fa7c9" },
      },
    ],
    life: {
      name: "Thin-coated Boat People",
      description:
        "Humans who never met real cold, so never invented coats or fireplaces. Superb swimmers and boat builders, with mastodons for neighbours and no land bridges to cross.",
    },
    score: { biodiversity: 70, yearsSurvived: 2600000 },
  },
};
