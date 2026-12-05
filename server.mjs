// Tiny JSON API for "Earth: What If?". node:http only.
// The Anthropic key stays here and never reaches the browser.
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { readFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { SCENARIOS, KNOBS, CAMERAS, DEFAULT_PLANET, BUDGET, GROUND, VOICE } from "./src/game/data.js";
import { FALLBACKS } from "./src/game/fallbacks.js";

const PORT = Number(process.env.PORT) || 3001;
const HOST = "127.0.0.1";
const MODEL = process.env.MODEL || "claude-fable-5-2";
const SUPPORTS_FALLBACKS = ["claude-fable", "claude-opus-5", "claude-sonnet-5-5"].some((p) => MODEL.startsWith(p));
const AI_TIMEOUT_MS = 20_000;
const TTS_TIMEOUT_MS = 15_000;
const BODY_LIMIT = 10 * 1024;
const VOICE_RE = /^[a-zA-Z]{2}-[a-zA-Z]{2}-\w+Neural$/;
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const PLANET_KEYS = ["ocean", "ice", "vegetation", "desert", "clouds", "lava"];

let client; // created lazily so a missing key never crashes startup
const getClient = () => (client ??= new Anthropic());

const list = (values) => values.map((v) => `"${v}"`).join(" | ");

const SCHEMA = `{
  "headline": "English, <= 12 words",
  "eras": [ exactly 3 items, in chronological order:
    { "year": "e.g. +100 years / +1 million years, or for past timelines 66 million years ago / Today",
      "title": "English, <= 6 words",
      "narration": "English, <= 30 words, documentary tone with a little dry humour",
      "camera": ${list(CAMERAS)},
      "focus": { "place": "English place name, <= 4 words", "lat": -90..90, "lon": -180..180 },
      "ground": { "terrain": ${list(GROUND.terrain)},
                  "time": ${list(GROUND.time)},
                  "subject": ${list(GROUND.subject)},
                  "event": ${list(GROUND.event)} },
      "planet": { "ocean": 0-1, "ice": 0-1, "vegetation": 0-1, "desert": 0-1, "clouds": 0-1, "lava": 0-1, "atmosphereColor": "#rrggbb" } } ],
  "life": { "name": "English", "description": "English, <= 30 words, how it adapted" },
  "score": { "biodiversity": 0-100, "yearsSurvived": number }
}`;

const SYSTEM_PROMPT = `You are the writer of a science documentary inside a game called "Earth: What If?". Something changes Earth's history (a disaster today, or a counterfactual in the deep past), and the player has spent a limited energy budget adjusting four planetary knobs. You reason about plausible physics, climate and biology, then narrate what happens to the planet over three eras. The result is shown on a projector: a 3D globe rendered from a real Earth map, which then dives down to a ground-level scene for most of each era. It has to be both scientifically motivated and visually dramatic.

The player's choices must visibly matter, because that is the whole game:
- Knobs that are sensible counter-measures for THIS specific scenario lead to clearly higher biodiversity and yearsSurvived.
- Knobs that are harmful or irrelevant to this scenario make the outcome clearly worse, and the narration says why.
- The planet values reflect the knob settings, for example a thicker atmosphere means more clouds, lower sea level means less ocean.

Planet values drive the render: ocean, ice, vegetation, desert, clouds, lava are coverage from 0 to 1, and atmosphereColor tints the sky. Present-day Earth is ocean ${DEFAULT_PLANET.ocean}, ice ${DEFAULT_PLANET.ice}, vegetation ${DEFAULT_PLANET.vegetation}, desert ${DEFAULT_PLANET.desert}, clouds ${DEFAULT_PLANET.clouds}, lava ${DEFAULT_PLANET.lava}, atmosphereColor ${DEFAULT_PLANET.atmosphereColor}. Ocean above 0.7 floods the coasts; below it, seabed is exposed.

Visual drama: three nearly identical planets look like nothing happened, which is the worst possible result on screen. Each era must differ from the previous era by at least 0.25 in at least two planet values, and atmosphereColor must shift noticeably too. The first era should already look different from present-day Earth. Keep every swing scientifically motivated. Even a good ending passes through a visibly rough middle era before it recovers.

Places: every era has a focus, a REAL, widely recognisable location on Earth where that era's story is most visible (for example Bangkok 13.75/100.5, Yucatan Peninsula 21/-89, Siberia 62/100, Amazon Basin -3/-60, Greenland 72/-40, Sahara Desert 23/13, Antarctica -80/0). lat and lon must be the true coordinates of that place (north and east positive), since the camera flies there on a real map. camera "zoom_place" flies down to the focus. At least 2 of the 3 eras use "zoom_place", on different places. At most one era may use another camera; it still carries a focus.

Ground scene: for each era the viewer then sees a low drone shot over terrain at the focus place, with a silhouette subject on the horizon and an optional event in the sky. The terrain is coloured by that era's planet values (ice, lava, flooding, vegetation, desert), so ground and planet must tell the same story. Choose the four ground values only from the lists in the schema:
- subject: whatever fits the era. "sauropod" or "theropod" only while dinosaurs exist, "mammoth" for cold eras, "city" for a living civilisation, "ruins" for a collapsed one, otherwise "bird_flock" or "none".
- event: use each event at most once across the three eras, and "none" when nothing dramatic is in the sky.
- terrain and time: vary them between eras, and pick a terrain that suits the real place.
- The narration describes what is visible in that ground shot at that place. It is read aloud by a British narrator, so write for the ear.

Counterfactual-past scenarios: the timeline runs from the past toward today, with year labels like "66 million years ago", "10 million years ago", and the last era is "Today". The knobs are tweaks applied to that ancient Earth. score.yearsSurvived is how long the dominant life of that timeline persisted, and life describes what rules the planet today (if the dinosaurs survived: what they evolved into; humour welcome). When the scenario is the asteroid missing the dinosaurs, the first era's ground has subject "sauropod" or "theropod" and event "meteor_miss": on screen the dinosaurs raise their heads and watch the fireball cross the sky and miss, so narrate them looking up.

Output format: respond with ONE JSON object and nothing else, no markdown fences, no commentary. Every string value is written in English. Never use the middle dot character. The JSON must match this schema exactly:
${SCHEMA}`;

function buildUserPrompt(scenario, knobs) {
  const past = scenario.prompt.startsWith("Counterfactual past");
  const lines = KNOBS.map((k) => {
    const v = knobs[k.id];
    return `- ${k.label}: ${v > 0 ? "+" : ""}${v}`;
  });
  return `Scenario "${scenario.title}": ${scenario.prompt}. ${scenario.desc}
Timeline: ${past ? 'counterfactual past, running from the past up to today (the last era is "Today")' : 'starts today and runs into the future (year labels like "+100 years")'}.

The player's knob settings. Each ranges from -3 (strong decrease) to +3 (strong increase), 0 means unchanged from ${past ? "the Earth of that ancient time" : "present-day Earth"}:
${lines.join("\n")}

Write the result JSON.`;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = (v, fb) => (typeof v === "number" && Number.isFinite(v) ? v : fb);
const str = (v, fb) => (typeof v === "string" && v.trim() ? v.trim() : fb);
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});

// A focus is usable only with a non-empty place and numeric lat/lon; otherwise take the fallback era's.
// The result is always valid, so camera "zoom_place" always has somewhere to fly.
function sanitizeFocus(raw, fbFocus) {
  const f = obj(raw);
  const place = str(f.place, "");
  if (!place || typeof f.lat !== "number" || !Number.isFinite(f.lat) || typeof f.lon !== "number" || !Number.isFinite(f.lon)) {
    return { ...fbFocus };
  }
  return { place: place.slice(0, 40), lat: clamp(f.lat, -90, 90), lon: clamp(f.lon, -180, 180) };
}

// Each ground value must come from its GROUND menu, else the fallback era's value.
function sanitizeGround(raw, fbGround) {
  const g = obj(raw);
  const out = {};
  for (const key of Object.keys(GROUND)) out[key] = GROUND[key].includes(g[key]) ? g[key] : fbGround[key];
  return out;
}

// Validate + clamp a model result; anything missing is filled from the scenario's fallback.
function sanitize(raw, scenarioId) {
  const fb = FALLBACKS[scenarioId];
  const r = obj(raw);
  const rawEras = Array.isArray(r.eras) ? r.eras : [];
  const eras = fb.eras.map((fbEra, i) => {
    const e = obj(rawEras[i]);
    const p = obj(e.planet);
    const planet = {};
    for (const k of PLANET_KEYS) planet[k] = clamp(num(p[k], fbEra.planet[k]), 0, 1);
    planet.atmosphereColor =
      typeof p.atmosphereColor === "string" && COLOR_RE.test(p.atmosphereColor)
        ? p.atmosphereColor
        : p.atmosphereColor === undefined ? fbEra.planet.atmosphereColor : DEFAULT_PLANET.atmosphereColor;
    return {
      year: str(e.year, fbEra.year),
      title: str(e.title, fbEra.title),
      narration: str(e.narration, fbEra.narration),
      camera: CAMERAS.includes(e.camera) ? e.camera : e.camera === undefined ? fbEra.camera : "wide",
      focus: sanitizeFocus(e.focus, fbEra.focus),
      ground: sanitizeGround(e.ground, fbEra.ground),
      planet,
    };
  });
  const life = obj(r.life);
  const score = obj(r.score);
  return {
    headline: str(r.headline, fb.headline),
    eras,
    life: {
      name: str(life.name, fb.life.name),
      description: str(life.description, fb.life.description),
    },
    score: {
      biodiversity: Math.round(clamp(num(score.biodiversity, fb.score.biodiversity), 0, 100)),
      yearsSurvived: Math.max(0, num(score.yearsSurvived, fb.score.yearsSurvived)),
    },
  };
}

class Failure extends Error {}

async function callClaude(scenario, knobs, signal) {
  const base = {
    model: MODEL,
    max_tokens: 16000,
    output_config: { effort: "low" }, // speed matters: 20s budget
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: buildUserPrompt(scenario, knobs) }],
  };
  const opts = { timeout: AI_TIMEOUT_MS, maxRetries: 0, signal };
  const c = getClient();
  const response = SUPPORTS_FALLBACKS
    ? await c.beta.messages.create(
        { ...base, betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" },
        opts,
      )
    : await c.messages.create(base, opts);

  if (response.stop_reason === "refusal") throw new Failure("refusal");
  const text = response.content
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Failure("no JSON in output");
  try {
    return JSON.parse(match[0]);
  } catch {
    throw new Failure("unparseable JSON");
  }
}

// Returns { result, source, reason }. Never throws.
async function simulate(scenario, knobs) {
  const controller = new AbortController();
  let timer;
  const hardTimeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Failure("timeout"));
    }, AI_TIMEOUT_MS);
  });
  try {
    const call = callClaude(scenario, knobs, controller.signal);
    call.catch(() => {}); // avoid an unhandled rejection if the race is lost
    const raw = await Promise.race([call, hardTimeout]);
    return { result: sanitize(raw, scenario.id), source: "ai" };
  } catch (err) {
    let reason;
    if (err instanceof Failure) {
      reason = err.message;
    } else if (err instanceof Anthropic.AuthenticationError) {
      reason = "auth";
      console.error("[simulate] authentication failed: check ANTHROPIC_API_KEY");
    } else if (err instanceof Anthropic.RateLimitError) {
      reason = "rate limit";
      console.error("[simulate] rate limited (429)");
    } else if (err instanceof Anthropic.APIConnectionTimeoutError) {
      reason = "timeout";
      console.error("[simulate] SDK request timed out");
    } else if (err instanceof Anthropic.APIError) {
      reason = `api ${err.status ?? "connection"}`;
      console.error(`[simulate] API error ${err.status ?? ""}: ${err.message}`);
    } else {
      reason = "error";
      console.error(`[simulate] unexpected error: ${err?.message ?? err}`);
    }
    return { result: FALLBACKS[scenario.id], source: "fallback", reason };
  } finally {
    clearTimeout(timer);
  }
}

function tts(text, voice) {
  const file = path.join(os.tmpdir(), `earth-tts-${randomUUID()}.mp3`);
  const env = { ...process.env, PATH: `${process.env.PATH || ""}:${path.join(os.homedir(), ".local/bin")}` };
  return new Promise((resolve, reject) => {
    execFile(
      process.env.EDGE_TTS || "edge-tts",
      ["--voice", voice, "--text", text, "--write-media", file],
      { timeout: TTS_TIMEOUT_MS, env },
      (err) => (err ? reject(err) : resolve()),
    );
  })
    .then(() => readFile(file))
    .finally(() => unlink(file).catch(() => {}));
}

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Content-Length": Buffer.byteLength(data) });
  res.end(data);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > BODY_LIMIT) throw new HttpError(413, "body too large");
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (!body || typeof body !== "object") throw new Error();
    return body;
  } catch {
    throw new HttpError(400, "invalid JSON");
  }
}

async function handleSimulate(req, res) {
  const body = await readJson(req);
  const scenario = SCENARIOS.find((s) => s.id === body.scenario);
  if (!scenario) throw new HttpError(400, "unknown scenario");
  const rawKnobs = obj(body.knobs);
  const knobs = {};
  let spent = 0;
  for (const k of KNOBS) {
    const v = Math.round(clamp(Number(rawKnobs[k.id]) || 0, -3, 3));
    knobs[k.id] = v;
    spent += Math.abs(v);
  }
  if (spent > BUDGET) throw new HttpError(400, `over budget: ${spent} > ${BUDGET}`);

  const start = Date.now();
  const { result, source, reason } = await simulate(scenario, knobs);
  console.log(`[simulate] ${scenario.id} ${source}${reason ? ` (${reason})` : ""} ${Date.now() - start}ms`);
  sendJson(res, 200, { ...result, source });
}

async function handleTts(req, res) {
  const body = await readJson(req);
  const text = typeof body.text === "string" ? body.text.trim() : "";
  const voice = body.voice === undefined ? VOICE : body.voice;
  if (!text || text.length > 500) throw new HttpError(400, "text must be 1 to 500 chars");
  if (typeof voice !== "string" || !VOICE_RE.test(voice)) throw new HttpError(400, "invalid voice");

  const start = Date.now();
  try {
    const audio = await tts(text, voice);
    console.log(`[tts] ${voice} ok ${audio.length}b ${Date.now() - start}ms`);
    res.writeHead(200, { "Content-Type": "audio/mpeg", "Content-Length": audio.length });
    res.end(audio);
  } catch (err) {
    console.error(`[tts] ${voice} failed (${err?.killed ? "timeout" : err?.code ?? err?.message}) ${Date.now() - start}ms`);
    sendJson(res, 500, { error: "tts failed" });
  }
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, "http://localhost");
  try {
    if (req.method === "GET" && pathname === "/api/health") {
      return sendJson(res, 200, { ok: true, model: MODEL, hasKey: Boolean(process.env.ANTHROPIC_API_KEY) });
    }
    if (req.method === "POST" && pathname === "/api/simulate") return await handleSimulate(req, res);
    if (req.method === "POST" && pathname === "/api/tts") return await handleTts(req, res);
    sendJson(res, 404, { error: "not found" });
  } catch (err) {
    if (res.headersSent) return res.end();
    if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
    console.error(`[server] ${err?.stack ?? err}`);
    sendJson(res, 500, { error: "internal error" });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`[server] http://${HOST}:${PORT} model=${MODEL}`);
  if (!process.env.ANTHROPIC_API_KEY) {
    console.warn("[server] WARNING: ANTHROPIC_API_KEY is not set, /api/simulate will always serve fallbacks");
  }
});
