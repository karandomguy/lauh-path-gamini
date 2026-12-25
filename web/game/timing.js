// When each word of a line is spoken. Bulbul sends sound without word timings,
// so we work them out: Dadi pauses at commas, and between two pauses the
// talking is shared out by the length of the words.
const FRAME = 0.01; // seconds
const PAUSE = 5; // frames of quiet that count as a pause
const weight = ({ text }) => 1.6 + text.length;
const length = (words) => words.reduce((sum, word) => sum + weight(word), 0);

// `voice` is { data, rate }: the samples of the recording and how many there are in a second.
export function timing(words, { data, rate }) {
  const step = Math.round(rate * FRAME), energy = [];
  for (let from = 0; from + step <= data.length; from += step) {
    let sum = 0;
    for (let i = from; i < from + step; i += 4) sum += data[i] ** 2;
    energy.push(sum);
  }
  const quiet = Math.max(...energy) * 0.001, talk = [], gaps = [];
  energy.forEach((sum, i) => {
    if (sum <= quiet) return;
    if (i - talk.at(-1) > PAUSE) gaps.push({ at: talk.length, long: (i - talk.at(-1)) * FRAME });
    talk.push(i); // frames with a voice in them
  });

  const phrases = [[]];
  for (const word of words) phrases.at(-1).push(word), word.pause && word !== words.at(-1) && phrases.push([]);
  const edges = [0]; // where each phrase begins, as a place in `talk`
  let said = 0;
  for (const phrase of phrases.slice(0, -1)) {
    said += length(phrase);
    const hoped = (said / length(words)) * talk.length, off = ({ at }) => Math.abs(at - hoped) / talk.length;
    const near = gaps.filter((gap) => gap.at > edges.at(-1) && off(gap) < 0.25).sort((a, b) => off(a) - a.long / 2 - (off(b) - b.long / 2));
    edges.push(near[0]?.at ?? Math.round(hoped));
  }
  edges.push(talk.length);
  return phrases.flatMap((phrase, n) => {
    let before = 0;
    return phrase.map((word) => {
      const share = before / length(phrase);
      before += weight(word);
      return (talk[Math.floor(edges[n] + share * (edges[n + 1] - edges[n]))] ?? 0) * FRAME;
    });
  });
}

// The same without a voice, when the line could not be spoken.
export const guess = (words) => 0.6 + words.reduce((sum, { text }) => sum + 0.16 + text.length * 0.045, 0); // seconds
export function evenly(words, seconds = guess(words)) {
  let before = 0;
  return words.map((word) => ((before += weight(word)) - weight(word)) / length(words) * seconds);
}
