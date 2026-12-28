let ctx;
const synth = window.speechSynthesis;

export function speak(text, volume) {
  if (!synth || !volume) return;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const voices = synth.getVoices();
  u.voice = voices.find((v) => /Samantha|Google US English|Aria|Jenny/.test(v.name)) ||
    voices.find((v) => v.lang === 'en-US') || null;
  u.lang = 'en-US';
  u.volume = volume;
  synth.speak(u);
}

export const hush = () => synth?.cancel();

export function chime(volume) {
  if (!volume) return;
  ctx ||= new AudioContext();
  [880, 1175].forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.14;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.18 * volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + 0.24);
  });
}
