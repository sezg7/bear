const MODES = {
  rain: { label: "Yağmur sesi", notes: [174.61, 220, 261.63], wave: "sine", interval: 1800 },
  focus: { label: "Yumuşak odak", notes: [196, 246.94, 293.66], wave: "triangle", interval: 2400 },
  dusk: { label: "Alacakaranlık", notes: [146.83, 220, 329.63], wave: "sine", interval: 3100 }
};

export function createAmbientPlayer(onChange = () => {}) {
  let context;
  let gain;
  let timer;
  let playing = false;
  let mode = "rain";
  let volume = 0.28;
  let step = 0;

  function playNote() {
    if (!context || !gain || !playing) return;
    const now = context.currentTime;
    const frequency = MODES[mode].notes[step++ % MODES[mode].notes.length];
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = MODES[mode].wave;
    oscillator.frequency.value = frequency;
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(0.035 * volume, now + 0.18);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
    oscillator.connect(envelope);
    envelope.connect(gain);
    oscillator.start(now);
    oscillator.stop(now + 1.55);
  }

  function stop() {
    playing = false;
    if (timer) clearInterval(timer);
    timer = undefined;
    gain?.disconnect();
    gain = undefined;
    onChange({ playing, mode, label: MODES[mode].label });
  }

  return {
    getState: () => ({ playing, mode, label: MODES[mode].label }),
    async toggle() {
      if (playing) return stop();
      const AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!AudioContextClass) throw new Error("Bu tarayıcı Web Audio sesini desteklemiyor.");
      context ??= new AudioContextClass();
      if (context.state === "suspended") await context.resume();
      gain = context.createGain();
      gain.connect(context.destination);
      playing = true;
      playNote();
      timer = setInterval(playNote, MODES[mode].interval);
      onChange({ playing, mode, label: MODES[mode].label });
    },
    setMode(nextMode) {
      if (!MODES[nextMode]) throw new Error("Müzik modu bulunamadı.");
      mode = nextMode;
      if (playing) {
        if (timer) clearInterval(timer);
        timer = setInterval(playNote, MODES[mode].interval);
      }
      onChange({ playing, mode, label: MODES[mode].label });
    },
    setVolume(value) {
      volume = Math.min(1, Math.max(0, Number(value) / 100));
    },
    destroy() {
      stop();
      void context?.close();
    }
  };
}
