// Runs on the audio thread. Turns the microphone into 16 kHz, 16-bit mono,
// in pieces of 100 ms.
const RATE = 16000, TAPS = 48, PIECE = 1600;

class SixteenK extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / RATE;
    // A low-pass filter, so sounds above 8 kHz do not fold back as noise.
    const cutoff = Math.min(0.5, (0.45 * RATE) / sampleRate), middle = (TAPS - 1) / 2;
    this.filter = Float32Array.from({ length: TAPS }, (_, i) => {
      const x = i - middle, window = 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / (TAPS - 1));
      return window * (x ? Math.sin(2 * Math.PI * cutoff * x) / (Math.PI * x) : 2 * cutoff);
    });
    this.past = new Float32Array(TAPS); // the end of the previous block
    this.at = 0; // where the next output sample falls, counted in input samples
    this.piece = new Int16Array(PIECE);
    this.filled = 0;
  }

  process([[input]]) {
    if (!input) return true;
    const sound = new Float32Array(TAPS + input.length);
    sound.set(this.past);
    sound.set(input, TAPS);
    const smooth = (i) => {
      let sum = 0;
      for (let k = 0; k < TAPS; k++) sum += sound[i + k] * this.filter[k];
      return sum;
    };
    for (; this.at < input.length; this.at += this.step) {
      const i = Math.floor(this.at), part = this.at - i;
      const value = part ? smooth(i) * (1 - part) + smooth(Math.min(i + 1, input.length)) * part : smooth(i);
      this.piece[this.filled++] = Math.max(-1, Math.min(1, value)) * 32767;
      if (this.filled === PIECE) {
        this.port.postMessage(this.piece.buffer, [this.piece.buffer]);
        this.piece = new Int16Array(PIECE);
        this.filled = 0;
      }
    }
    this.at -= input.length;
    this.past = sound.slice(input.length);
    return true;
  }
}

registerProcessor("sixteen-k", SixteenK);
