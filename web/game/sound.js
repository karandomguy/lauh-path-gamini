// Every sound is made here from tones and noise, so there is nothing to download.
// Whatever plays while you talk stays quiet, because the microphone hears it too.
const NOTES = [0, 2, 4, 7, 9, 12, 14, 16]; // a five-note scale, so words play a tune as they land
const SOON = 0.012; // a sound asked for right now would lose its first instant

export class Sound {
  voices = "voice"; // the folder with the spoken lines
  own = {}; // lines of a new story, which came with it

  constructor(context = new AudioContext()) {
    this.context = context;
    this.out = new GainNode(this.context, { gain: 1 });
    // Loud moments are pressed down, and the last step keeps them from distorting.
    this.out.connect(new DynamicsCompressorNode(this.context, { threshold: -12, ratio: 6 })).connect(new GainNode(this.context, { gain: 0.75 })).connect(this.context.destination);
    const { sampleRate } = this.context, noise = this.context.createBuffer(1, sampleRate, sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.noise = noise;
    this.lastChuff = 0;
    this.lastNote = -1;
  }
  wake() {
    return this.context.resume();
  }
  tone(pitch, length, { type = "sine", loud = 0.2, slide = 1, after = 0, hold = 0 } = {}) {
    const start = this.context.currentTime + SOON + after, tone = new OscillatorNode(this.context, { type, frequency: pitch }), gain = new GainNode(this.context, { gain: 0 });
    tone.frequency.exponentialRampToValueAtTime(pitch * slide, start + length);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud, start + (hold ? 0.05 : 0.006));
    if (hold) gain.gain.setValueAtTime(loud, start + length * hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    tone.connect(gain).connect(this.out);
    tone.start(start);
    tone.stop(start + length + 0.02);
  }
  hiss(length, { pitch = 1000, sharp = 1, loud = 0.2, slide = 1, after = 0, type = "bandpass" } = {}) {
    const start = this.context.currentTime + SOON + after, source = new AudioBufferSourceNode(this.context, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(this.context, { type, frequency: pitch, Q: sharp }), gain = new GainNode(this.context, { gain: loud });
    filter.frequency.exponentialRampToValueAtTime(pitch * slide, start + length);
    gain.gain.setValueAtTime(loud, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    source.connect(filter).connect(gain).connect(this.out);
    source.start(start, Math.random());
    source.stop(start + length + 0.02);
  }
  plank(text) {
    if (this.context.currentTime - this.lastNote < 0.05) return;
    this.lastNote = this.context.currentTime;
    const note = NOTES[(text.length * 3 + text.charCodeAt(0)) % NOTES.length], pitch = 294 * 2 ** (note / 12);
    this.tone(pitch, 0.34, { type: "triangle", loud: 0.12 });
    this.tone(pitch * 3.9, 0.07, { loud: 0.05 });
    this.hiss(0.04, { pitch: 700, loud: 0.2 });
  }
  // The wooden knock alone, for words that Dadi speaks herself
  knock() {
    this.hiss(0.05, { pitch: 640, loud: 0.34 });
    this.tone(190, 0.08, { type: "triangle", loud: 0.1, slide: 0.6 });
  }
  tick() {
    this.tone(1900, 0.03, { loud: 0.05 });
  }
  letter() {
    this.tone(1175, 0.16, { type: "triangle", loud: 0.1 });
  }
  wrong() {
    [0, 0.13].forEach((after) => this.tone(155, 0.16, { type: "square", loud: 0.07, after, slide: 0.86 }));
  }
  crack() {
    for (const after of [0, 0.05, 0.13]) this.hiss(0.12, { pitch: 2300 - after * 6000, sharp: 0.7, loud: 1.3, after });
    this.tone(150, 0.4, { type: "square", loud: 0.16, slide: 0.5 });
  }
  gold() {
    [0, 4, 7, 12, 16].forEach((note, i) => this.tone(587 * 2 ** (note / 12), 0.7, { type: "triangle", loud: 0.2, after: i * 0.055 }));
  }
  lost() {
    this.tone(720, 1.2, { type: "sawtooth", loud: 0.13, slide: 0.22 }); // the fall
    this.hiss(0.6, { pitch: 260, loud: 1.2, type: "lowpass" });
    this.hiss(0.5, { pitch: 700, sharp: 0.5, loud: 0.9, after: 1.3, slide: 0.6 }); // the parachute opens
  }
  chime() {
    [0, -4, -7].forEach((note, i) => this.tone(659 * 2 ** (note / 12), 1.1, { loud: 0.24, after: i * 0.24 }));
  }
  bell(times) {
    for (let i = 0; i < times; i++) for (const [part, loud] of [[1, 0.22], [2.76, 0.1], [5.4, 0.05]]) this.tone(660 * part, 1.2, { loud, after: i * 0.42 });
  }
  whistle(length = 0.9) {
    for (const pitch of [466, 587, 698]) for (const [part, loud] of [[1, 0.09], [1.006, 0.07], [2, 0.03]]) this.tone(pitch * part, length, { type: "triangle", loud, slide: 1.03, hold: 0.7 });
    this.hiss(length, { pitch: 1700, sharp: 0.6, loud: 0.12 });
  }
  // The ship comes closer, humming like a musical saw.
  ship() {
    for (let i = 0; i < 6; i++) this.tone(i % 2 ? 760 : 420, 0.3, { loud: 0.12, slide: i % 2 ? 0.55 : 1.8, after: i * 0.27, hold: 0.8 });
    this.tone(70, 1.8, { type: "sawtooth", loud: 0.07, slide: 1.6, hold: 0.8 });
  }
  beam() {
    for (const pitch of [160, 163, 321]) this.tone(pitch, 1.2, { type: "sawtooth", loud: 0.05, slide: 3.2, hold: 0.7 });
  }
  zap() {
    this.tone(1500, 0.22, { type: "square", loud: 0.05, slide: 0.12 });
    [12, 16, 19].forEach((note, i) => this.tone(587 * 2 ** (note / 12), 0.3, { type: "triangle", loud: 0.09, after: 0.05 + i * 0.05 }));
  }
  // The ship swallows somebody.
  gulp() {
    this.tone(520, 0.34, { type: "triangle", loud: 0.2, slide: 0.3 });
    this.tone(110, 0.16, { loud: 0.3, slide: 2.4, after: 0.36 });
    this.hiss(0.12, { pitch: 300, loud: 0.5, type: "lowpass", after: 0.36 });
  }
  // Your points start to count more.
  more(times) {
    for (let i = 0; i < times + 1; i++) this.tone(440 * 2 ** ((i * 4 + times) / 12), 0.22, { type: "square", loud: 0.05, after: 0.3 + i * 0.07 });
  }
  away() {
    this.tone(300, 1, { loud: 0.14, slide: 6, hold: 0.6 });
    this.hiss(0.8, { pitch: 500, sharp: 0.6, loud: 0.4, slide: 5 });
  }
  // A small tune for coming home, on the five notes of raga Bhupali.
  home() {
    [[4, 0], [7, 0.2], [9, 0.4], [12, 0.6], [14, 1], [16, 1.2], [14, 1.4], [12, 1.8], [9, 2.2], [12, 2.6]].forEach(([note, after]) => {
      for (const [part, loud] of [[1, 0.17], [2.003, 0.06], [3.01, 0.03]]) this.tone(294 * 2 ** (note / 12) * part, 1.3 / part ** 0.5, { type: "triangle", loud, after });
    });
  }
  // Four beats to every turn of the big wheels.
  chuff(travelled, speed) {
    if (speed < 14 || travelled - this.lastChuff < 38) return;
    this.lastChuff = travelled;
    this.hiss(Math.max(0.07, 0.17 - speed / 5000), { pitch: 420 + speed * 0.7, sharp: 0.5, loud: 0.16, slide: 0.6 });
  }
  // A spoken line, or nothing if it cannot be fetched. The game goes on without it.
  async load(name) {
    try {
      const reply = await fetch(this.own[name] ? `data:audio/mpeg;base64,${this.own[name]}` : `${this.voices}/${name}.mp3`);
      return reply.ok ? await this.context.decodeAudioData(await reply.arrayBuffer()) : null;
    } catch {
      return null;
    }
  }
  play(buffer) {
    if (!buffer) return 0;
    this.voice?.stop();
    this.voice = new AudioBufferSourceNode(this.context, { buffer });
    this.voice.connect(new GainNode(this.context, { gain: 1.4 })).connect(this.out);
    this.voice.start();
    return buffer.duration;
  }
}
