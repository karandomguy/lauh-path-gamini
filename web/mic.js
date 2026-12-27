// The microphone as a stream of 100 ms pieces of 16 kHz, 16-bit mono sound.
//
// A microphone can open without any error and still send pure silence: a muted
// headset, a virtual device, a closed laptop, or macOS blocking the browser.
// A working one always picks up a little noise. So when every sample is zero we
// try the next microphone, and say so plainly if none of them works.
const CLEAN = { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true };
const RAW = { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false };
const PATIENCE = 1800; // ms to wait for the first sound

export async function openMic(onPiece) {
  const tried = [];
  const attempt = async (sound) => {
    const mic = await open(sound);
    if (await mic.alive) return mic;
    mic.close();
    tried.push(mic);
  };
  let mic = (await attempt(CLEAN)) || (await attempt(RAW));
  if (!mic) {
    const used = tried.map((m) => m.id);
    for (const { kind, deviceId } of await navigator.mediaDevices.enumerateDevices()) {
      if (mic || kind !== "audioinput" || deviceId === "default" || used.includes(deviceId)) continue;
      mic = await attempt({ ...CLEAN, deviceId: { exact: deviceId } }).catch(() => null);
    }
  }
  if (!mic) throw new Error(silence([...new Set(tried.map((m) => m.name))]));
  mic.onPiece = onPiece;
  return mic;
}

async function open(sound) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: sound });
  const [track] = stream.getAudioTracks();
  const context = new AudioContext();
  await context.audioWorklet.addModule(new URL("mic-worklet.js", import.meta.url));
  const resampler = new AudioWorkletNode(context, "sixteen-k");
  const mute = new GainNode(context, { gain: 0 }); // keeps the graph running without playing you back
  new MediaStreamAudioSourceNode(context, { mediaStream: stream }).connect(resampler).connect(mute).connect(context.destination);

  const mic = {
    name: track.label || "your microphone",
    id: track.getSettings().deviceId,
    onPiece: () => {},
    close() {
      if (context.state === "closed") return;
      resampler.port.onmessage = null;
      track.stop();
      context.close();
    },
  };
  mic.alive = new Promise((resolve) => {
    setTimeout(resolve, PATIENCE, false);
    resampler.port.onmessage = ({ data }) => {
      const samples = new Int16Array(data);
      if (samples.some(Boolean)) resolve(true);
      mic.onPiece(data, loudness(samples));
    };
  });
  await context.resume();
  return mic;
}

// Tells your voice from the room. The room is the quietest it has been lately, and a voice is much louder.
export function voiceFinder() {
  let room = 1;
  return (level) => {
    room = Math.min(level, room * 1.03 + 0.0001);
    return level > Math.max(0.01, room * 3);
  };
}

const loudness = (samples) => Math.sqrt(samples.reduce((sum, x) => sum + x * x, 0) / samples.length) / 32768;

const silence = (names) =>
  `Only silence came from ${names.join(", ")}. On a Mac, open System Settings, Privacy & Security, Microphone, and switch on this browser. ` +
  "Then quit the browser fully and open it again. Also check that the laptop lid is open and your headset is not muted.";
