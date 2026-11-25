/*
 * Audio. Everything is synthesised at runtime through one compressed bus, so the
 * game ships without a single audio file and the hit sounds can be driven
 * continuously by impact strength rather than picked from a handful of samples.
 *
 * `playHit(strength)` is the one that matters: a soft dink and a full-power
 * smash are the same synth with the pitch, the click transient and the amount of
 * rubber ring all scaled by the impulse the physics actually produced.
 */

let tbAudioContext = null;
let tbMasterGain = null;
let tbMusicGain = null;
let tbCompressor = null;
let tbMusicVoice = null;

function tbAudioSettings() {
  return JSON.parse(localStorage.getItem("tetherballOptions") || "{}");
}

function tbSfxEnabled() {
  return tbAudioSettings().sfx !== false;
}

function tbMusicEnabled() {
  return tbAudioSettings().music !== false;
}

function tbEnsureAudio() {
  if (!tbAudioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return null;
    tbAudioContext = new AudioContextClass();
    tbCompressor = tbAudioContext.createDynamicsCompressor();
    tbCompressor.threshold.value = -21;
    tbCompressor.knee.value = 17;
    tbCompressor.ratio.value = 5;
    tbCompressor.attack.value = .004;
    tbCompressor.release.value = .2;
    tbCompressor.connect(tbAudioContext.destination);
    tbMasterGain = tbAudioContext.createGain();
    tbMasterGain.gain.value = tbAudioSettings().effectsVolume ?? .9;
    tbMasterGain.connect(tbCompressor);
    tbMusicGain = tbAudioContext.createGain();
    tbMusicGain.gain.value = .3;
    tbMusicGain.connect(tbCompressor);
  }
  if (tbAudioContext.state === "suspended") tbAudioContext.resume();
  return tbAudioContext;
}

function tbTone(frequency, duration = .1, type = "sine", volume = .055, delay = 0, endFrequency = null, destination = null) {
  const audio = tbEnsureAudio();
  if (!audio) return;
  const now = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, now);
  if (endFrequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
  gain.gain.setValueAtTime(.0001, now);
  gain.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), now + .01);
  gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
  oscillator.connect(gain).connect(destination || tbMasterGain);
  oscillator.start(now);
  oscillator.stop(now + duration + .02);
}

function tbNoise(duration = .18, volume = .025, delay = 0, frequency = 900, type = "bandpass", q = .8) {
  const audio = tbEnsureAudio();
  if (!audio) return;
  const frames = Math.max(1, Math.floor(audio.sampleRate * duration));
  const buffer = audio.createBuffer(1, frames, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < frames; index += 1) {
    data[index] = (Math.random() * 2 - 1) * Math.pow(1 - index / frames, 1.6);
  }
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  filter.type = type;
  filter.frequency.value = frequency;
  filter.Q.value = q;
  gain.gain.value = volume;
  source.buffer = buffer;
  source.connect(filter).connect(gain).connect(tbMasterGain);
  source.start(audio.currentTime + delay);
}

/**
 * A ball strike. `strength` is 0..1 off the real impulse, and it moves the
 * pitch, the transient and the tail together the way hitting a rubber ball
 * harder actually does.
 */
function playHit(strength = .5, kind = "hand") {
  if (!tbSfxEnabled()) return;
  const power = Math.max(.05, Math.min(1, strength));
  const base = kind === "fist" ? 210 : 168;
  const pitch = base * (.72 + power * .68);
  tbTone(pitch, .07 + power * .05, "square", .05 + power * .1, 0, pitch * .42);
  tbTone(pitch * .5, .12 + power * .09, "triangle", .03 + power * .07, .004, pitch * .26);
  tbNoise(.05 + power * .07, .03 + power * .07, 0, 900 + power * 2300, "bandpass", 1.1);
  /* The hollow rubber ring that follows a hard smash. */
  if (power > .55) tbTone(pitch * 2.1, .17, "sine", .02 * power, .02, pitch * 1.1);
}

/** Rope creak, pitched by tension. Only fires when the rope is really loaded. */
function playRopeTension(tension) {
  if (!tbSfxEnabled()) return;
  const load = Math.max(0, Math.min(1, (tension - 14) / 34));
  if (load <= .02) return;
  tbTone(96 + load * 130, .2, "sawtooth", .012 + load * .022, 0, 78 + load * 60);
  tbNoise(.14, .006 + load * .012, 0, 420 + load * 700, "bandpass", 3);
}

function playSfx(name, amount = 1) {
  if (!tbSfxEnabled()) return;
  if (name === "ui") {
    tbTone(520, .06, "triangle", .04);
    tbTone(770, .07, "sine", .026, .034);
  } else if (name === "back") {
    tbTone(400, .07, "triangle", .038, 0, 260);
  } else if (name === "pole") {
    tbTone(760, .28, "sine", .05 * amount, 0, 470);
    tbTone(1180, .22, "triangle", .03 * amount, .006, 880);
    tbNoise(.16, .028 * amount, 0, 2400, "highpass");
  } else if (name === "ground") {
    tbTone(120, .1, "sine", .035 * amount, 0, 72);
    tbNoise(.09, .022 * amount, 0, 640, "lowpass");
  } else if (name === "step") {
    tbTone(78, .05, "sine", .02, 0, 54);
    tbNoise(.05, .012, 0, 1500, "highpass");
  } else if (name === "jump") {
    tbNoise(.09, .02, 0, 1100, "bandpass");
    tbTone(210, .12, "triangle", .026, 0, 340);
  } else if (name === "whiff") {
    tbNoise(.14, .022, 0, 1750, "bandpass", 2.4);
  } else if (name === "block") {
    tbTone(148, .1, "square", .05, 0, 96);
    tbNoise(.08, .03, 0, 700, "lowpass");
  } else if (name === "serveCue") {
    tbTone(520, .12, "triangle", .05);
    tbTone(700, .12, "triangle", .045, .1);
    tbTone(930, .18, "sine", .05, .2);
  } else if (name === "whistle") {
    tbTone(1440, .36, "sine", .095, 0, 1900);
    tbTone(1720, .27, "triangle", .05, .045, 1340);
    tbNoise(.2, .018, 0, 2300, "highpass");
  } else if (name === "foul") {
    tbTone(1440, .3, "sine", .09, 0, 1120);
    tbTone(1120, .34, "sine", .08, .3, 820);
    tbNoise(.24, .022, 0, 2100, "highpass");
  } else if (name === "count") {
    tbTone(660, .1, "square", .05);
  } else if (name === "play") {
    tbTone(600, .12, "triangle", .06);
    tbTone(900, .18, "triangle", .05, .1);
  } else if (name === "gamePoint") {
    tbTone(880, .16, "triangle", .05);
    tbTone(1170, .2, "sine", .04, .12);
  } else if (name === "gameWin") {
    [523, 659, 784, 1047].forEach((frequency, index) => {
      tbTone(frequency, .42, "square", .06, index * .085);
      tbTone(frequency / 2, .46, "triangle", .032, index * .085);
    });
    tbNoise(.8, .05, .06, 1200, "bandpass");
  } else if (name === "setWin") {
    [392, 523, 659, 784, 988, 1175].forEach((frequency, index) => {
      tbTone(frequency, .6, "square", .055, index * .1);
      tbTone(frequency * 1.5, .5, "triangle", .026, index * .1 + .05);
    });
    tbNoise(1.3, .06, .1, 1400, "bandpass");
  }
}

/* ---------------------------------------------------------------- soundtrack */

/*
 * The soundtrack, and the transport bar that drives it.
 *
 * The record is authored as folders on disk and the folder a track sits in is
 * what decides when it plays -- menu music in the menus, gameplay music during a
 * rally, late-game music once the rope is nearly out, championship music for a
 * decider. TB_MUSIC_LIBRARY below is a transcription of that tree, so adding a
 * song means dropping the file in the right folder and naming it here.
 *
 * Tracks stream from <audio> elements rather than Web Audio buffers: these are
 * multi-megabyte wavs and decoding one into memory would stall the frame.
 */

const TB_MUSIC_ROOT = "../music/";
const TB_MUSIC_ALBUM = "Tetherball: Official Game Soundtrack";

/** Areas, in the order the bar lists them. `folder` is only for reference. */
const TB_MUSIC_CONTEXTS = [
  { key: "menu", label: "Main Menu" },
  { key: "match", label: "Gameplay" },
  { key: "serve", label: "Serve & Start" },
  { key: "late", label: "Late Game" },
  { key: "championship", label: "Championship" },
  { key: "victory", label: "Win Screen" }
];

/**
 * Sleeve art. Drop files in `assets/music/` under these names -- the extension
 * is deliberately left off, because the loader tries each of TB_MUSIC_ART_TYPES
 * in turn and takes the first that decodes, so `album.jpg` straight out of an
 * export works without being converted first. Anything still missing falls back
 * to a sleeve generated from the title, so a half-populated folder never shows a
 * broken image. Most of the record uses the album cover -- the six singles are
 * the exceptions and carry their own.
 */
const TB_MUSIC_ART = {
  album: "assets/music/album",
  single1: "assets/music/single-1",
  single2: "assets/music/single-2",
  single3: "assets/music/single-3",
  single4: "assets/music/single-4",
  single5: "assets/music/single-5",
  single6: "assets/music/single-6"
};

/* Tried in order. WebP first: it is the smallest, so if both exist it wins. */
const TB_MUSIC_ART_TYPES = ["webp", "jpg", "jpeg", "png", "avif"];

/* The record in running order. `file` is where the audio actually lives. */
const TB_MUSIC_LIBRARY = [
  { track: 1, title: "First Serve", artist: "Porchlight Static", art: "single1", area: "menu", file: "01Main_Menu/First Serve.wav" },
  { track: 2, title: "Wrap Around", artist: "Rope Burn", art: "single2", area: "match", file: "02Gameplay/Lyrics/Wrap Around.wav", variant: "Vocal" },
  { track: 3, title: "Orbit Line", artist: "Porchlight Static", art: "album", area: "match", file: "02Gameplay/Instrumental/Orbit Line.wav", variant: "Instrumental" },
  { track: 4, title: "Clockwise", artist: "Porchlight Static", art: "album", area: "match", file: "02Gameplay/Instrumental/Clockwise.wav", variant: "Instrumental" },
  { track: 5, title: "No Slack", artist: "Rope Burn", art: "single3", area: "match", file: "02Gameplay/Lyrics/No Slack.wav", variant: "Vocal" },
  { track: 6, title: "Pole Position", artist: "Porchlight Static", art: "album", area: "menu", file: "01Main_Menu/Pole Position.wav" },
  { track: 7, title: "Reverse It", artist: "Porchlight Static", art: "album", area: "match", file: "02Gameplay/Instrumental/Reverse it.wav", variant: "Instrumental" },
  { track: 8, title: "Around Again", artist: "Sundown Drive", art: "single4", area: "match", file: "02Gameplay/Lyrics/Around Again.wav", variant: "Vocal" },
  { track: 9, title: "Rope Tension", artist: "Porchlight Static", art: "album", area: "late", file: "04Late_Game/Rope Tension.wav" },
  { track: 10, title: "Second Swing", artist: "Porchlight Static", art: "album", area: "serve", file: "03Serve_And_Start/Second Swing.wav" },
  { track: 11, title: "Tightening Spiral", artist: "Porchlight Static", art: "album", area: "late", file: "04Late_Game/Tightening Spiral.wav" },
  { track: 12, title: "One More Wrap", artist: "Rope Burn", art: "single5", area: "late", file: "04Late_Game/One More Wrap.wav" },
  { track: 13, title: "Counterspin", artist: "Porchlight Static", art: "album", area: "match", file: "02Gameplay/Instrumental/Counterspin.wav", variant: "Instrumental" },
  { track: 14, title: "Playground Voltage", artist: "Porchlight Static", art: "album", area: "match", file: "02Gameplay/Instrumental/Playground Voltage.wav", variant: "Instrumental" },
  { track: 15, title: "Last Revolution", artist: "Sundown Drive", art: "single6", area: "championship", file: "05Championship/Last Revolution.wav" },
  { track: 16, title: "Full Wrap", artist: "Porchlight Static", art: "album", area: "championship", file: "05Championship/Full Wrap.wav" },
  { track: 17, title: "Backyard Static", artist: "Porchlight Static", art: "album", area: "match", file: "02Gameplay/Instrumental/Backyard Static.wav" }
];

/* The win screen has no folder of its own, so it borrows the championship cuts. */
const TB_MUSIC_BORROWED = { victory: "championship" };

function tbMusicSrc(track) {
  return TB_MUSIC_ROOT + track.file.split("/").map(encodeURIComponent).join("/");
}

function tbMusicContext(key) {
  return TB_MUSIC_CONTEXTS.find((entry) => entry.key === key) || TB_MUSIC_CONTEXTS[0];
}

function tbTracksFor(area) {
  if (area === "menu") return tbAlbumOrder();
  const source = TB_MUSIC_BORROWED[area] || area;
  return TB_MUSIC_LIBRARY.filter((track) => track.area === source);
}

/** The whole record in release order, for the credits and the queue. */
function tbAlbumOrder() {
  return [...TB_MUSIC_LIBRARY].sort((a, b) => a.track - b.track);
}

/** A stable sleeve colour per title, for the generated fallback art. */
function tbTrackArt(title) {
  let hash = 0;
  for (let index = 0; index < title.length; index += 1) {
    hash = (hash * 31 + title.charCodeAt(index)) % 360;
  }
  return [`hsl(${hash} 62% 46%)`, `hsl(${(hash + 42) % 360} 54% 16%)`];
}

/* ------------------------------------------------------------------ engine */

const TBMusic = (() => {
  const favouriteKey = "tetherballSoundtrackFavourites";
  let savedLikes = [];
  try { const saved = JSON.parse(localStorage.getItem(favouriteKey) || "[]"); if (Array.isArray(saved)) savedLikes = saved; } catch {}
  const inner = {
    element: null,
    area: "menu",
    order: [],
    index: 0,
    volume: .7,
    unlocked: false,
    wanted: false,
    shuffled: true,
    repeat: "all",
    liked: new Set(savedLikes),
    listeners: new Set(),
    fade: null,
    failures: 0
  };

  function shuffle(list) {
    const copy = [...list];
    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [copy[index], copy[swap]] = [copy[swap], copy[index]];
    }
    return copy;
  }

  function announce() {
    const snapshot = status();
    inner.listeners.forEach((listener) => listener(snapshot));
  }

  function buildOrder(area) {
    const tracks = tbTracksFor(area);
    return inner.shuffled ? shuffle(tracks) : tracks;
  }

  function current() {
    return inner.order[inner.index] || null;
  }

  function element() {
    if (inner.element) return inner.element;
    const audio = new Audio();
    audio.preload = "auto";
    audio.volume = inner.volume;
    audio.addEventListener("ended", () => {
      if (inner.repeat === "one") {
        audio.currentTime = 0;
        start();
        return;
      }
      if (inner.repeat === "off" && inner.index === inner.order.length - 1) {
        audio.pause();
        announce();
        return;
      }
      next();
    });
    /* A track that will not load must not wedge the queue -- but a queue where
       nothing loads must not race through itself either: advancing on every
       error turns a bad music path into a burst of failed loads, one per track,
       as fast as the network can refuse them. Give up after one full lap and let
       the synth bed cover the silence. */
    audio.addEventListener("error", () => {
      inner.failures += 1;
      if (inner.failures >= Math.max(inner.order.length, 3)) {
        inner.wanted = false;
        audio.pause();
        tbPlaySynthBed(inner.area === "menu" ? "menu" : "match", inner.area);
        announce();
        return;
      }
      next();
    });
    /* A track that reaches playback clears the slate, so an unrelated failure
       later on still gets a fresh lap rather than inheriting an old tally. */
    audio.addEventListener("playing", () => {
      inner.failures = 0;
      announce();
    });
    ["play", "pause", "loadedmetadata", "durationchange", "timeupdate", "volumechange"]
      .forEach((event) => audio.addEventListener(event, announce));
    inner.element = audio;
    return audio;
  }

  function load(track, autoplay) {
    const audio = element();
    audio.src = tbMusicSrc(track);
    if (autoplay && tbMusicEnabled() && inner.unlocked) start();
    announce();
  }

  function start() {
    if (!tbMusicEnabled() || !inner.order.length) return;
    const track = current();
    if (!track) return;
    const audio = element();
    if (!audio.src) audio.src = tbMusicSrc(track);
    inner.wanted = true;
    const attempt = audio.play();
    /* Autoplay policy refuses until the page has been interacted with; treat
       that as still locked rather than as a failure worth surfacing. */
    if (attempt && attempt.catch) attempt.catch(() => { inner.unlocked = false; });
    announce();
  }

  function pause() {
    inner.wanted = false;
    if (inner.element) inner.element.pause();
    announce();
  }

  /** Ramp the element down, swap the source, ramp back up. */
  function crossfade(track) {
    const audio = element();
    if (inner.fade) clearInterval(inner.fade);
    if (!inner.wanted || audio.paused) {
      load(track, false);
      return;
    }
    const target = inner.volume;
    let level = audio.volume;
    inner.fade = setInterval(() => {
      level -= target / 12;
      if (level > 0) {
        audio.volume = Math.max(0, level);
        return;
      }
      clearInterval(inner.fade);
      inner.fade = null;
      audio.volume = 0;
      load(track, true);
      let rising = 0;
      const up = setInterval(() => {
        rising += target / 12;
        audio.volume = Math.min(target, rising);
        if (rising >= target) clearInterval(up);
      }, 45);
    }, 45);
  }

  function next() {
    if (!inner.order.length) return;
    inner.index = (inner.index + 1) % inner.order.length;
    load(current(), true);
  }

  function previous() {
    if (!inner.order.length) return;
    const audio = element();
    /* Standard transport behaviour: restart the track unless already near its
       start, in which case step back one. */
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      announce();
      return;
    }
    inner.index = (inner.index - 1 + inner.order.length) % inner.order.length;
    load(current(), true);
  }

  function status() {
    const audio = inner.element;
    const track = current();
    return {
      title: track ? track.title : "",
      artist: track ? track.artist : "",
      album: TB_MUSIC_ALBUM,
      artwork: track ? TB_MUSIC_ART[track.art] : "",
      artColours: track ? tbTrackArt(track.title) : tbTrackArt("Tetherball"),
      trackNumber: track ? track.track : 0,
      variant: track ? track.variant || "" : "",
      area: inner.area,
      areaLabel: tbMusicContext(inner.area).label,
      playing: Boolean(audio) && !audio.paused && !audio.ended,
      enabled: tbMusicEnabled(),
      unlocked: inner.unlocked,
      elapsed: audio ? audio.currentTime || 0 : 0,
      duration: audio && Number.isFinite(audio.duration) ? audio.duration : 0,
      volume: inner.volume,
      shuffled: inner.shuffled,
      repeat: inner.repeat,
      liked: track ? inner.liked.has(track.track) : false,
      library: tbAlbumOrder().map((entry) => ({ ...entry, liked: inner.liked.has(entry.track) })),
      queue: inner.order.map((entry, position) => ({
        ...entry,
        position,
        current: position === inner.index,
        liked: inner.liked.has(entry.track),
        src: tbMusicSrc(entry)
      }))
    };
  }

  return {
    status,
    subscribe(listener) {
      inner.listeners.add(listener);
      listener(status());
      return () => inner.listeners.delete(listener);
    },
    /** Switch area. A repeat of the current area is ignored. */
    setArea(area, { force = false } = {}) {
      /* The running order is built even with music switched off: the bar still
         has to show the playlist, and only playback is actually gated. */
      if (inner.area === area && inner.order.length && !force) return;
      inner.area = area;
      inner.order = buildOrder(area);
      inner.index = 0;
      const track = current();
      if (!track) return;
      if (inner.element && inner.wanted) crossfade(track);
      else load(track, true);
    },
    unlock() {
      if (inner.unlocked) return;
      inner.unlocked = true;
      if (inner.wanted || !inner.element) start();
      else if (inner.element && inner.element.paused) start();
    },
    play: start,
    pause,
    /** Turn the soundtrack back on, persisting it like the Options toggle does. */
    enable() {
      const options = tbAudioSettings();
      if (options.music === false) {
        options.music = true;
        localStorage.setItem("tetherballOptions", JSON.stringify(options));
      }
    },
    toggle() {
      const audio = inner.element;
      if (audio && !audio.paused) {
        pause();
        return;
      }
      /* Play means play: if the soundtrack was switched off, switch it on. */
      this.enable();
      this.unlock();
      if (!inner.order.length) this.setArea(inner.area, { force: true });
      start();
    },
    next() { this.unlock(); next(); },
    previous() { this.unlock(); previous(); },
    playTrack(position) {
      this.unlock();
      if (position < 0 || position >= inner.order.length) return;
      inner.index = position;
      load(current(), true);
    },
    seek(fraction) {
      const audio = inner.element;
      if (!audio || !Number.isFinite(audio.duration)) return;
      audio.currentTime = Math.max(0, Math.min(1, fraction)) * audio.duration;
      announce();
    },
    setVolume(volume) {
      inner.volume = Math.max(0, Math.min(1, volume));
      if (inner.element) inner.element.volume = inner.volume;
      if (tbMusicGain) tbMusicGain.gain.value = .3 * inner.volume;
      announce();
    },
    getVolume() { return inner.volume; },
    setShuffle(on) {
      inner.shuffled = Boolean(on);
      const track = current();
      inner.order = buildOrder(inner.area);
      /* Keep playing whatever is playing; only the running order changes. */
      const at = track ? inner.order.findIndex((entry) => entry.track === track.track) : 0;
      inner.index = at < 0 ? 0 : at;
      announce();
    },
    isShuffled() { return inner.shuffled; },
    cycleRepeat() {
      inner.repeat = inner.repeat === "all" ? "one" : inner.repeat === "one" ? "off" : "all";
      announce();
    },
    playLibraryTrack(trackNumber) {
      const selected = TB_MUSIC_LIBRARY.find(({ track }) => track === trackNumber);
      if (!selected) return;
      this.enable();
      inner.unlocked = true;
      inner.failures = 0;
      if (inner.fade) { clearInterval(inner.fade); inner.fade = null; element().volume = inner.volume; }
      const position = inner.order.findIndex(({ track }) => track === trackNumber);
      if (position < 0) {
        inner.index += 1;
        inner.order.splice(inner.index, 0, selected);
      } else inner.index = position;
      load(selected, true);
    },
    toggleLike(trackNumber = current()?.track) {
      if (!TB_MUSIC_LIBRARY.some(({ track }) => track === trackNumber)) return;
      if (inner.liked.has(trackNumber)) inner.liked.delete(trackNumber);
      else inner.liked.add(trackNumber);
      try { localStorage.setItem(favouriteKey, JSON.stringify([...inner.liked])); } catch {}
      announce();
    },
    stop() {
      if (inner.fade) clearInterval(inner.fade);
      inner.fade = null;
      inner.wanted = false;
      if (inner.element) {
        inner.element.pause();
        inner.element.removeAttribute("src");
      }
      announce();
    }
  };
})();

/* --------------------------------------------------- game-facing entry points */

/** Switch the soundtrack to an area. Safe to call every frame. */
function playMusic(area) {
  if (!TB_MUSIC_CONTEXTS.some((entry) => entry.key === area)) return;
  if (tbMusicVoice) {
    clearInterval(tbMusicVoice.timer);
    tbMusicVoice = null;
  }
  TBMusic.setArea(area);
}

function stopMusic() {
  if (tbMusicVoice) {
    clearInterval(tbMusicVoice.timer);
    tbMusicVoice = null;
  }
  TBMusic.stop();
}

/** Retry playback that autoplay policy refused before the first interaction. */
function tbResumeMusic() {
  TBMusic.unlock();
}

function setMusicVolume(volume) {
  const options = tbAudioSettings();
  options.musicVolume = volume;
  localStorage.setItem("tetherballOptions", JSON.stringify(options));
  TBMusic.setVolume(volume);
}

function tbMusicVolume() {
  return tbAudioSettings().musicVolume ?? .7;
}

/** What is playing, for the physics readout. */
function tbNowPlaying() {
  const now = TBMusic.status();
  if (now.title) return { title: now.title, area: now.area, source: "file" };
  if (tbMusicVoice) return { title: "synth bed", area: tbMusicVoice.key, source: "bed" };
  return null;
}
/**
 * Fallback beds: looping arpeggios synthesised on the spot, used only when the
 * soundtrack files cannot be played.
 */
const TB_MUSIC_BEDS = {
  menu: {
    tempo: 108,
    root: 196,
    pattern: [0, 7, 12, 7, 3, 10, 15, 10],
    bass: [0, 0, -5, -5],
    wave: "triangle",
    gain: .3
  },
  match: {
    tempo: 136,
    root: 174.6,
    pattern: [0, 5, 7, 12, 7, 5, 3, 7],
    bass: [0, -5, -7, -5],
    wave: "square",
    gain: .22
  },
  victory: {
    tempo: 128,
    root: 261.6,
    pattern: [0, 4, 7, 12, 16, 12, 7, 4],
    bass: [0, 0, 5, 7],
    wave: "triangle",
    gain: .32
  }
};

function tbSemitone(root, steps) {
  return root * Math.pow(2, steps / 12);
}

/** Start a synth bed. `area` is remembered so playMusic can tell it is current. */
function tbPlaySynthBed(bedKey, area) {
  const bed = TB_MUSIC_BEDS[bedKey];
  if (!bed) return;
  if (tbMusicVoice && tbMusicVoice.key === area) return;
  if (tbMusicVoice) {
    clearInterval(tbMusicVoice.timer);
    tbMusicVoice = null;
  }
  const audio = tbEnsureAudio();
  if (!audio) return;
  tbMusicGain.gain.value = bed.gain * tbMusicVolume();

  const beat = 60 / bed.tempo / 2;
  let step = 0;
  const tick = () => {
    if (!tbMusicEnabled()) { stopMusic(); return; }
    const note = bed.pattern[step % bed.pattern.length];
    tbTone(tbSemitone(bed.root, note), beat * 1.7, bed.wave, .05, 0, null, tbMusicGain);
    if (step % 2 === 0) {
      const bassNote = bed.bass[Math.floor(step / 2) % bed.bass.length];
      tbTone(tbSemitone(bed.root / 2, bassNote), beat * 3.2, "sine", .08, 0, null, tbMusicGain);
    }
    if (step % 4 === 2) tbNoise(.06, .012, 0, 5200, "highpass");
    step += 1;
  };
  tick();
  tbMusicVoice = { key: area || bedKey, timer: setInterval(tick, beat * 1000) };
}
