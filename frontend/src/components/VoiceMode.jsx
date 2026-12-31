import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import SignalOrb from './SignalOrb';

const MAX_SECONDS = 60;
const RATE = 16000;
const SILENCE_MS = 1500; // silence après la parole = message terminé
const MIN_VOICE_MS = 250; // en dessous, c'est un bruit (clic, toux), pas une phrase
const MIN_THRESHOLD = 0.02; // volume minimal considéré comme de la parole

// Enregistrement du navigateur (webm…) -> WAV 16 kHz mono en base64, format accepté par Gemini
const toWavBase64 = async (blob) => {
  const context = new AudioContext();
  const audio = await context.decodeAudioData(await blob.arrayBuffer());
  context.close();
  const offline = new OfflineAudioContext(1, Math.ceil(audio.duration * RATE), RATE);
  const source = offline.createBufferSource();
  source.buffer = audio;
  source.connect(offline.destination);
  source.start();
  const samples = (await offline.startRendering()).getChannelData(0);
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, value) => [...value].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 32767, true));
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.readAsDataURL(new Blob([view], { type: 'audio/wav' }));
  });
};

// Mode vocal mains libres : on parle, le message part tout seul dès qu'on se tait, puis le micro
// se rouvre après la réponse. Clic sur l'orb : mettre en pause / reprendre / couper la réponse.
const VoiceMode = ({ ask, transcribe, onClose }) => {
  const [state, setState] = useState('idle');
  const [level, setLevel] = useState(undefined);
  const [note, setNote] = useState('');
  const [said, setSaid] = useState(''); // dernière phrase comprise
  const alive = useRef(true);
  const recording = useRef(null); // { recorder, stream, context, chunks, frame }
  const starting = useRef(false);
  const submitRef = useRef(() => {});
  const utterances = useRef([]); // gardées en mémoire, sinon « onend » peut ne jamais arriver
  const speech = useRef(0); // ignore la fin d'une lecture qu'on a coupée

  const release = () => {
    const r = recording.current;
    if (!r) return;
    recording.current = null;
    cancelAnimationFrame(r.frame);
    r.recorder.onstop = null;
    if (r.recorder.state !== 'inactive') r.recorder.stop();
    r.stream.getTracks().forEach((t) => t.stop());
    r.context.close();
  };

  const stopSpeaking = () => {
    speech.current += 1;
    window.speechSynthesis?.cancel();
  };

  const listen = async () => {
    if (starting.current || recording.current) return;
    starting.current = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const context = new AudioContext();
      context.resume();
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      const data = new Uint8Array(analyser.fftSize);
      const recorder = new MediaRecorder(stream);
      const chunks = [];
      recorder.ondataavailable = (e) => chunks.push(e.data);
      recorder.start(250);
      recording.current = { recorder, stream, context, chunks };
      setState('listening');

      const startedAt = performance.now();
      let previous = startedAt;
      let noise = 0.01; // bruit de fond, ajusté en continu
      let voiced = 0;
      let lastVoice = 0;
      // le volume du micro anime l'orb et détecte la fin de la phrase
      const meter = () => {
        if (!recording.current) return;
        analyser.getByteTimeDomainData(data);
        const rms = Math.sqrt(data.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / data.length);
        setLevel(Math.min(1, rms * 5));
        const now = performance.now();
        if (rms > Math.max(MIN_THRESHOLD, noise * 3)) {
          voiced += Math.min(now - previous, 100);
          lastVoice = now;
        } else {
          noise += (rms - noise) * 0.05;
          if (voiced < MIN_VOICE_MS && now - lastVoice > 500) voiced = 0;
        }
        previous = now;
        const spoke = voiced >= MIN_VOICE_MS;
        const tooLong = now - startedAt > MAX_SECONDS * 1000;
        if (spoke && (now - lastVoice > SILENCE_MS || tooLong)) {
          submitRef.current();
          return;
        }
        if (tooLong) {
          // rien n'a été dit : on repart d'un enregistrement vide
          release();
          listen();
          return;
        }
        recording.current.frame = requestAnimationFrame(meter);
      };
      recording.current.frame = requestAnimationFrame(meter);
    } catch {
      setState('idle');
      setNote('Micro indisponible : autorisez le micro dans le navigateur.');
    } finally {
      starting.current = false;
    }
  };

  const speak = (reply) => {
    const synth = window.speechSynthesis;
    const clean = reply.replace(/[*_#`>]/g, '');
    const lang = /[\u0600-\u06FF]/.test(clean) ? 'ar' : 'fr';
    const voice = synth?.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang));
    if (!voice) {
      // pas de voix installée pour cette langue : on affiche la réponse et on réécoute
      setNote(reply);
      listen();
      return;
    }
    synth.cancel();
    setState('speaking');
    const id = ++speech.current;
    const done = () => alive.current && id === speech.current && listen();
    // phrase par phrase : certains navigateurs coupent les longs textes
    const parts = clean.match(/[^.!?؟]+[.!?؟]*/g) || [clean];
    utterances.current = parts.map((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.voice = voice;
      u.lang = voice.lang;
      if (i === parts.length - 1) u.onend = u.onerror = done;
      return u;
    });
    utterances.current.forEach((u) => synth.speak(u));
  };

  // fin de phrase : transcription puis envoi direct
  const submit = async () => {
    const r = recording.current;
    if (!r) return;
    cancelAnimationFrame(r.frame);
    setState('thinking');
    setLevel(undefined);
    await new Promise((resolve) => {
      r.recorder.onstop = resolve;
      r.recorder.stop();
    });
    release();
    try {
      const message = (await transcribe(await toWavBase64(new Blob(r.chunks, { type: r.recorder.mimeType })))).trim();
      if (!alive.current) return;
      if (!message) {
        listen();
        return;
      }
      setSaid(message);
      setNote('');
      const reply = await ask(message);
      if (alive.current) speak(reply);
    } catch (e) {
      // pas de relance automatique après une erreur (quota…) : clic sur l'orb pour réessayer
      if (!alive.current) return;
      setNote(e.userMessage || 'L’IA ne répond pas pour le moment. Réessayez.');
      setState('idle');
    }
  };
  submitRef.current = submit;

  useEffect(() => {
    alive.current = true;
    window.speechSynthesis?.getVoices();
    listen();
    return () => {
      alive.current = false;
      release();
      stopSpeaking();
    };
  }, []);

  const toggle = () => {
    if (state === 'thinking') return;
    if (state === 'listening') {
      release();
      setLevel(undefined);
      setState('idle');
    } else {
      stopSpeaking();
      listen();
    }
  };

  const hint = { idle: 'En pause : cliquez pour reprendre', listening: 'Je vous écoute…', thinking: 'Un instant…', speaking: 'Cliquez pour interrompre' }[state];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-6 p-6">
      <button type="button" aria-label="Revenir aux messages" onClick={onClose} className="absolute right-4 top-4 rounded-full p-2 text-white/70 hover:bg-white/10">
        <X className="h-5 w-5" />
      </button>
      <SignalOrb state={state} level={level} size={204} color="#7c3aed" highlight="#a855f7" onClick={toggle} ariaLabel={state === 'listening' ? 'Mettre en pause' : 'Parler à l’IA'} />
      <p className="m-0 text-xs text-white/50">{hint}</p>
      {said && <p dir="auto" className="m-0 max-h-24 overflow-y-auto text-center text-sm text-white/90">{said}</p>}
      {note && <p role="status" dir="auto" className="m-0 max-h-48 overflow-y-auto text-center text-sm text-white/70">{note}</p>}
    </div>
  );
};

export default VoiceMode;
