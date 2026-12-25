import { openMic } from "./mic.js";
import { micTrouble, openLine } from "./talk.js";

const $ = (id) => document.getElementById(id);
const show = (id) => ["start", "live", "fix", "result"].forEach((s) => ($(s).hidden = s !== id));
const make = (tag, text, className = "") => Object.assign(document.createElement(tag), { textContent: text, className });
const SETTING = "steady", TALK_SECONDS = 60;
const SPEECH = 0.012; // loudness that counts as talking

let sentences = [], reading = false, started = false, at = 0, take = null, hint = 0, timer = 0, truth = {}, last = {};

async function ask(path, body) {
  const reply = await fetch(path, body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const answer = await reply.json().catch(() => ({ detail: "The server gave no answer." }));
  if (!reply.ok) throw new Error(answer.detail);
  return answer;
}

function trouble(message) {
  $("trouble").textContent = message;
  $("trouble").hidden = !message;
}

async function begin(mode) {
  trouble("");
  reading = mode === "read";
  at = 0;
  started = false;
  $("track").replaceChildren();
  $("sentence").textContent = "Looking for a working microphone. Say something…";
  $("count").textContent = "";
  $("next").disabled = true;
  show("live");
  const pieces = new Map();
  take = null;
  let mic;
  try {
    mic = await openMic((piece, level) => {
      take?.hear(piece);
      $("level").firstElementChild.style.width = `${Math.min(100, level * 500)}%`;
      if (take && !started && level > SPEECH) start();
    });
  } catch (error) {
    trouble(micTrouble(error));
    return show("start");
  }
  take = await openLine({
    path: `/ws/talk?${new URLSearchParams({ language: reading ? "hi-IN" : $("language").value, setting: SETTING })}`,
    onMessage({ type, piece, words }) {
      if (!pieces.has(piece)) $("track").append(pieces.set(piece, make("span", "")).get(piece));
      const place = pieces.get(piece);
      if (type === "partial" && place.dataset.final) return;
      if (type === "final") place.dataset.final = "yes";
      place.style.display = "contents";
      place.replaceChildren(...words.map((w) => make("span", w.text, `plank${w.english ? " english" : ""}${type === "partial" ? " unsure" : ""}`)));
      $("track").scrollTop = $("track").scrollHeight;
    },
    onEnd({ done, error }) {
      mic.close();
      clearInterval(timer);
      clearTimeout(hint);
      if (done) return finished(done);
      trouble(error);
      show("start");
    },
  });
  if (!take) return; // it said why it could not start
  $("sentence").textContent = "Say “नमस्ते” to start.";
  $("next").textContent = "Start anyway";
  $("count").textContent = `Listening to ${mic.name}.`;
  hint = setTimeout(() => {
    $("count").textContent = `I can't hear you on ${mic.name}. Speak closer, or pick another microphone in your sound settings.`;
    $("next").disabled = false;
  }, 6000);
}

function start() {
  if (started) return;
  started = true;
  clearTimeout(hint);
  $("next").disabled = false;
  if (reading) return sentence();
  let left = TALK_SECONDS;
  $("sentence").textContent = "Talk about your day. What happened at work? What will you do this weekend?";
  $("next").textContent = "Stop";
  const tick = () => {
    $("count").textContent = `${left} seconds left`;
    if (left-- <= 0) finish();
  };
  tick();
  timer = setInterval(tick, 1000);
}

function sentence() {
  $("sentence").textContent = sentences[at].replaceAll("*", "");
  $("next").textContent = at === sentences.length - 1 ? "Finish" : "Next";
  $("count").textContent = `${at + 1} of ${sentences.length}. Press Space when you have read it.`;
}

function finish() {
  clearInterval(timer);
  $("next").disabled = true;
  $("count").textContent = "Waiting for the last words…";
  // The end of the last word is still on its way from the microphone.
  setTimeout(() => take.stop(), 400);
}

$("next").onclick = () => (!started ? start() : reading && ++at < sentences.length ? sentence() : finish());
addEventListener("keydown", (e) => {
  if (e.code === "Space" && !$("live").hidden && document.activeElement !== $("next") && !$("next").disabled) {
    e.preventDefault();
    $("next").click();
  }
});

function finished({ take, words }) {
  if (!words.length) {
    trouble("Sarvam heard no words. Check that the right microphone is on, then try again.");
    return show("start");
  }
  truth = { take };
  if (reading) return score({ sentences: at });
  $("words").replaceChildren(
    ...words.map((word) => {
      const plank = make("button", word.text, `plank${word.english ? " english" : ""}`);
      plank.setAttribute("aria-pressed", !!word.english);
      plank.onclick = () => plank.setAttribute("aria-pressed", plank.classList.toggle("english"));
      return plank;
    }),
  );
  show("fix");
}

$("fixed").onclick = () =>
  score({ words: [...$("words").children].map((p) => ({ text: p.textContent, english: p.classList.contains("english") })) });

async function score(facts) {
  Object.assign(truth, facts);
  try {
    last = await ask("/api/score", truth);
  } catch (error) {
    trouble(error.message);
    return show("start");
  }
  const { go, checks, english, caught, by_codemix, wrong, wrong_per_minute, first_sign, typical_delay, in_time, missed } = last;
  $("verdict").textContent = go ? "Go" : "Not yet";
  $("verdict").className = go ? "go" : "";
  const lights = [
    [checks.caught, `Caught ${caught} of ${english} English words. Codemix found ${by_codemix}, and the word list added ${caught - by_codemix}. The game needs 85%.`],
    [checks.wrong, `${wrong.length} wrong alarm${wrong.length === 1 ? "" : "s"}, or ${wrong_per_minute} a minute. The game needs fewer than 1.`],
    [checks.speed, typical_delay === null ? "No verdicts to time." : `Codemix usually took ${typical_delay} seconds, and ${Math.round(in_time * 100)}% came within 2.5. The game needs 80%. The first sign of a word usually came after ${first_sign}.`],
  ];
  $("signals").replaceChildren(...lights.map(([ok, text]) => make("li", text, ok ? "go" : "")));
  $("misses").replaceChildren(...table("Missed", ["Said", "Heard"], missed.map((m) => [m.said, m.heard || "nothing"])), ...table("Wrongly called English", ["Heard", "Said"], wrong.map((w) => [w.heard, w.said || "nothing"])));
  $("settings").replaceChildren();
  $("compare").disabled = false;
  show("result");
}

function table(title, heads, rows) {
  if (!rows.length) return [];
  const body = make("table", "");
  const line = (cells, tag) => body.insertRow().append(...cells.map((c) => make(tag, c)));
  line(heads, "th");
  rows.forEach((row) => line(row, "td"));
  return [make("h3", title), body];
}

$("compare").onclick = async () => {
  $("compare").disabled = true;
  let left = last.seconds + 5;
  const tick = () => ($("settings").textContent = `Playing your recording to Sarvam in five ways at once. About ${Math.max(1, left--)} seconds left.`);
  tick();
  const waiting = setInterval(tick, 1000);
  try {
    last.settings = await ask("/api/compare", truth);
    const rows = last.settings.map((s) => (s.error ? [s.setting, s.error, "", "", ""] : [s.setting, `${s.caught} of ${s.english} (codemix ${s.by_codemix})`, String(s.wrong.length), s.typical_delay === null ? "none" : `${s.typical_delay} s`, s.go ? "Go" : "Not yet"]));
    $("settings").replaceChildren(...table("Five ways to split speech", ["Setting", "Caught", "Wrong", "Usual delay", "Verdict"], rows));
  } catch (error) {
    $("settings").textContent = error.message;
  }
  clearInterval(waiting);
};

$("copy").onclick = async () => {
  await navigator.clipboard.writeText(JSON.stringify(last));
  $("copy").textContent = "Copied";
  setTimeout(() => ($("copy").textContent = "Copy result"), 1500);
};
$("again").onclick = () => show("start");
$("read").onclick = () => begin("read");
$("free").onclick = () => begin("free");
$("meanings").onclick = async () => {
  $("meanings").disabled = true;
  $("prism").textContent = "Asking Prism 32 questions…";
  try {
    last = await ask("/api/meanings", {});
    const { right, asked, typical, wrong } = last;
    $("prism").replaceChildren(make("p", `Prism got ${right} of ${asked} right, usually in ${typical} seconds.`), ...table("Got wrong", ["English", "Own word", "Same?", "Prism"], wrong.map((w) => [w.english, w.own, w.same ? "yes" : "no", `${Math.round(w.sure * 100)}% yes`])));
  } catch (error) {
    $("prism").textContent = error.message;
  }
  $("meanings").disabled = false;
};

const material = await ask("/api/test").catch((error) => ({ sentences: [], key: true, failed: trouble(error.message) }));
sentences = material.sentences;
if (!material.key) trouble("No API key yet. Put SARVAM_API_KEY in the .env file and restart.");
