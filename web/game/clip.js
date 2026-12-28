// You, telling the whole story. When the ride is over, the words you said right go to our server once.
// Sarvam learns your voice from them and tells the story in it. We save neither the words nor the voice.
import { $, make } from "./stage.js";
import { ENGLISH, code } from "./text.js";

// The story in your voice as a file, or nothing. A story is an old one or a new one that carries its pass.
export async function tellAsYou(yours, { id, pass }, server) {
  const words = yours.recording();
  if (!words || (id === "new" && !pass)) return null;
  const query = new URLSearchParams({ language: code, ...(id === "new" ? { same: pass } : { tale: id }) });
  return fetch(`${server}/yours?${query}`, { method: "POST", body: words, signal: AbortSignal.timeout(20000) })
    .then((reply) => (reply.ok ? reply.blob() : null))
    .catch(() => null);
}

// The strip on the ticket: one button to listen, one to pass it on
export function strip(clip, { english }, onPlay) {
  const sound = Object.assign(make("audio"), { preload: "auto" }), title = make("b", "", "Putting your words together…"), about = make("small", "", "Soon you will hear yourself");
  const play = Object.assign(make("button", "play"), { disabled: true, ariaLabel: "Listen", onclick: () => (sound.paused ? sound.play().then(onPlay) : sound.pause()) });
  const pass = Object.assign(make("button", "pass"), { hidden: true }), done = make("i"), all = make("div", "yours waiting", play, make("p", "", title, about), pass, done, sound);
  sound.onplay = sound.onpause = () => play.classList.toggle("on", !sound.paused);
  sound.ontimeupdate = () => (done.style.width = `${(sound.currentTime / sound.duration || 0) * 100}%`);
  clip.then((blob) => {
    if (!blob) return all.remove();
    const file = new File([blob], `me-telling-${english.toLowerCase().replace(/[^a-z]+/g, "-")}.mp3`, { type: "audio/mpeg" });
    sound.src = URL.createObjectURL(file);
    title.textContent = `You, telling “${english}”`;
    about.textContent = "Every word right. An AI copy of your voice, by Sarvam";
    all.classList.remove("waiting"), (play.disabled = pass.hidden = false);
    const phone = navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches;
    pass.textContent = phone ? "Send" : "Save";
    pass.onclick = () => (phone ? navigator.share({ files: [file], text: `An AI copy of my voice tells “${english}” in ${ENGLISH}. I won back the words in Lauh Path Gamini.` }).catch(() => {}) : Object.assign(make("a"), { href: sound.src, download: file.name }).click());
  });
  return all;
}
export const hush = () => $("ticket").querySelector("audio")?.pause();
