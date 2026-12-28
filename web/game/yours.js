// While you play by voice, this keeps the words you said right. They stay here in your browser until the ride is over.
const RATE = 16000, GAP = 0.15; // samples and seconds
const LEAST = 3.2, ENOUGH = 9, MOST = 14; // seconds of your voice: too little, plenty, and all that Sarvam takes
const PIECES = 30; // three seconds of sound are always enough to find your last word in

export class Yours {
  now = []; // the last pieces of sound
  words = []; // { samples, alone }

  // `alone` means that Dadi was not talking at the same time
  hear(piece, isVoice, alone) {
    this.now.push({ samples: new Int16Array(piece), isVoice, alone });
    if (this.now.length > PIECES) this.now.shift();
  }
  // That was the right word, so keep the last thing you said. A short gap is still the same word.
  keep() {
    const last = this.now.findLastIndex((p) => p.isVoice);
    let first = last;
    for (let i = last; i >= 0 && first - i <= 3; i--) if (this.now[i].isVoice) first = i;
    const pieces = this.now.slice(Math.max(0, first - 1), last + 2);
    this.now = [];
    if (last - first >= 1) this.words.push({ samples: pieces.flatMap((p) => [...p.samples]), alone: pieces.every((p) => p.alone) });
  }
  // Your words one after the other. The ones without Dadi come first, and the others only help out.
  recording() {
    const chosen = [], pause = Array(RATE * GAP).fill(0);
    let seconds = 0;
    for (const { samples, alone } of [...this.words].sort((a, b) => b.alone - a.alone)) {
      const more = samples.length / RATE + GAP;
      if (seconds + more > MOST || (!alone && seconds > ENOUGH)) continue;
      chosen.push(...samples, ...pause);
      seconds += more;
    }
    return seconds < LEAST ? null : wav(chosen);
  }
}

export function wav(samples) {
  const data = new DataView(new ArrayBuffer(44 + samples.length * 2)), text = (at, word) => [...word].forEach((c, i) => data.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF"), data.setUint32(4, 36 + samples.length * 2, true), text(8, "WAVEfmt "), data.setUint32(16, 16, true);
  data.setUint16(20, 1, true), data.setUint16(22, 1, true), data.setUint32(24, RATE, true), data.setUint32(28, RATE * 2, true), data.setUint16(32, 2, true), data.setUint16(34, 16, true);
  text(36, "data"), data.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => data.setInt16(44 + i * 2, s, true));
  return data.buffer;
}
