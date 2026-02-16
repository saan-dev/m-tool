'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { MixerProject, MixerTrack, TrackComment } from '@/types/mixer';

type MixerProps = {
  project: MixerProject;
  onChange: (project: MixerProject) => void;
};

type TrackAudioNodes = {
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  panner: StereoPannerNode;
  reverbSend: GainNode;
  delaySend: GainNode;
};

type FxNodes = {
  master: GainNode;
  convolver: ConvolverNode;
  reverbWet: GainNode;
  delayWet: GainNode;
  delayFeedback: GainNode;
  delayNode: DelayNode;
};

let sharedAudioContext: AudioContext | null = null;

const getAudioContext = (): AudioContext | null => {
  if (typeof window === 'undefined') return null;
  const AudioCtor =
    window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtor) return null;
  if (!sharedAudioContext) sharedAudioContext = new AudioCtor();
  return sharedAudioContext;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

const formatTime = (valueSec: number): string => {
  const safe = Math.max(0, valueSec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60)
    .toString()
    .padStart(2, '0');
  return `${mins}:${secs}`;
};

const getReturnIdByEffect = (project: MixerProject, effect: 'reverb' | 'delay') => {
  return project.returns.find((item) => item.effect === effect)?.id ?? null;
};

const createImpulseResponse = (context: AudioContext, seconds = 2): AudioBuffer => {
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const impulse = context.createBuffer(2, length, context.sampleRate);

  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const data = impulse.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      const decay = Math.pow(1 - i / length, 2.2);
      data[i] = (Math.random() * 2 - 1) * decay;
    }
  }

  return impulse;
};

function Waveform({
  url,
  peaks,
  currentTime,
  duration,
  comments,
  onSeek
}: {
  url: string;
  peaks?: number[];
  currentTime: number;
  duration: number;
  comments: TrackComment[];
  onSeek: (timeSec: number) => void;
}) {
  const [resolvedPeaks, setResolvedPeaks] = useState<number[] | undefined>(peaks);

  useEffect(() => {
    let canceled = false;
    if (peaks && peaks.length > 0) {
      setResolvedPeaks(peaks);
      return () => {
        canceled = true;
      };
    }

    const decode = async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const arrayBuffer = await response.arrayBuffer();
        const context = getAudioContext();
        if (!context) return;
        const decoded = await context.decodeAudioData(arrayBuffer.slice(0));
        const channel = decoded.getChannelData(0);
        const barsCount = 180;
        const block = Math.max(1, Math.floor(channel.length / barsCount));
        const next: number[] = [];
        for (let i = 0; i < barsCount; i += 1) {
          const start = i * block;
          const end = Math.min(channel.length, start + block);
          let peak = 0;
          for (let j = start; j < end; j += 1) {
            const value = Math.abs(channel[j]);
            if (value > peak) peak = value;
          }
          next.push(peak);
        }
        if (!canceled) setResolvedPeaks(next);
      } catch {
        // Keep fallback bars if CORS/decode is blocked.
      }
    };

    void decode();
    return () => {
      canceled = true;
    };
  }, [peaks, url]);

  const bars = useMemo(() => {
    const raw = resolvedPeaks && resolvedPeaks.length > 0 ? resolvedPeaks : Array.from({ length: 180 }, () => 0.08);
    const max = Math.max(...raw, 0.0001);
    const normalized = raw.map((value) => clamp(value / max, 0, 1));

    // Smooth with a small moving average to avoid jagged/unrealistic bars.
    const smoothed = normalized.map((_, index) => {
      const start = Math.max(0, index - 2);
      const end = Math.min(normalized.length - 1, index + 2);
      let sum = 0;
      let count = 0;
      for (let i = start; i <= end; i += 1) {
        sum += normalized[i];
        count += 1;
      }
      return count > 0 ? sum / count : normalized[index];
    });

    // Gentle compression to get a more "filled" SoundCloud-like look.
    return smoothed.map((value) => Math.pow(value, 0.62));
  }, [resolvedPeaks]);

  return (
    <div
      className="relative h-20 w-full cursor-pointer overflow-hidden rounded-sm border border-[#555] bg-[#1f1f1f]"
      onClick={(event) => {
        if (!duration) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const ratio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
        onSeek(duration * ratio);
      }}
    >
      <div className="absolute inset-y-0 left-0 right-0 top-1/2 h-[1px] bg-[#3a3a3a]" />
      <div
        className="grid h-full items-center px-1"
        style={{
          gridTemplateColumns: `repeat(${bars.length}, minmax(0, 1fr))`,
          columnGap: '1px'
        }}
      >
        {bars.map((value, index) => (
          <div
            key={`${index}_${value}`}
            className="w-full bg-slate-400"
            style={{ height: `${Math.max(2, Math.round(value * 92))}%`, opacity: 0.85 }}
          />
        ))}
      </div>

      {duration > 0 ? (
        <div
          className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#ff9f1c]"
          style={{ left: `${clamp(currentTime / duration, 0, 1) * 100}%` }}
        />
      ) : null}

      {duration > 0
        ? comments.map((comment) => (
            <div
              key={comment.id}
              className="pointer-events-none absolute bottom-1 h-2 w-2 rounded-full bg-emerald-400"
              style={{ left: `${clamp(comment.timeSec / duration, 0, 1) * 100}%` }}
              title={`${formatTime(comment.timeSec)} - ${comment.text}`}
            />
          ))
        : null}
    </div>
  );
}

function TrackRow({
  track,
  reverbReturnId,
  delayReturnId,
  currentTime,
  trackDuration,
  onSeek,
  onChange,
  onAddComment
}: {
  track: MixerTrack;
  reverbReturnId: string | null;
  delayReturnId: string | null;
  currentTime: number;
  trackDuration: number;
  onSeek: (timeSec: number) => void;
  onChange: (track: MixerTrack) => void;
  onAddComment: (trackId: string, text: string, timeSec: number) => void;
}) {
  const [commentText, setCommentText] = useState('');

  const reverbValue = reverbReturnId ? (track.sends[reverbReturnId] ?? 0) : 0;
  const delayValue = delayReturnId ? (track.sends[delayReturnId] ?? 0) : 0;

  return (
    <div className="space-y-2 rounded-sm border border-[#555] bg-[#2a2a2a] p-3">
      <div className="grid gap-3 md:grid-cols-[160px_auto_1fr_1fr_1fr_1fr] md:items-center">
        <p className="truncate text-sm font-medium text-slate-100">{track.name}</p>

        <button
          type="button"
          onClick={() => onChange({ ...track, mute: !track.mute })}
          className={`rounded-sm border px-2 py-1 text-xs ${
            track.mute ? 'border-amber-400 bg-amber-400/20 text-amber-100' : 'border-[#777] bg-[#333] text-slate-200'
          }`}
        >
          {track.mute ? 'Muted' : 'Mute'}
        </button>

        <label className="text-xs text-slate-300">
          Volume
          <input
            type="range"
            min={0}
            max={1.2}
            step={0.01}
            value={track.volume}
            onChange={(event) => onChange({ ...track, volume: Number.parseFloat(event.target.value) })}
            className="mt-1 w-full"
          />
        </label>

        <label className="text-xs text-slate-300">
          Pan
          <input
            type="range"
            min={-1}
            max={1}
            step={0.01}
            value={track.pan}
            onChange={(event) => onChange({ ...track, pan: Number.parseFloat(event.target.value) })}
            className="mt-1 w-full"
          />
        </label>

        <label className="text-xs text-slate-300">
          Reverb
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={reverbValue}
            onChange={(event) => {
              if (!reverbReturnId) return;
              onChange({
                ...track,
                sends: {
                  ...track.sends,
                  [reverbReturnId]: Number.parseFloat(event.target.value)
                }
              });
            }}
            className="mt-1 w-full"
          />
        </label>

        <label className="text-xs text-slate-300">
          Delay
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={delayValue}
            onChange={(event) => {
              if (!delayReturnId) return;
              onChange({
                ...track,
                sends: {
                  ...track.sends,
                  [delayReturnId]: Number.parseFloat(event.target.value)
                }
              });
            }}
            className="mt-1 w-full"
          />
        </label>
      </div>

      <Waveform
        url={track.stem.downloadURL}
        peaks={track.stem.waveformPeaks}
        currentTime={currentTime}
        duration={trackDuration}
        comments={track.comments ?? []}
        onSeek={onSeek}
      />

      <div className="grid gap-2 md:grid-cols-[1fr_auto]">
        <input
          value={commentText}
          onChange={(event) => setCommentText(event.target.value)}
          placeholder={`Add comment at ${formatTime(currentTime)}`}
          className="rounded-sm border border-[#666] bg-[#1f1f1f] px-2 py-1 text-xs text-slate-200"
        />
        <button
          type="button"
          onClick={() => {
            const text = commentText.trim();
            if (!text) return;
            onAddComment(track.id, text, currentTime);
            setCommentText('');
          }}
          className="rounded-sm border border-[#777] bg-[#333] px-3 py-1 text-xs text-slate-100"
        >
          Add Comment
        </button>
      </div>

      {(track.comments ?? []).length > 0 ? (
        <div className="space-y-1 rounded-sm border border-[#4d4d4d] bg-[#232323] p-2">
          {(track.comments ?? []).map((comment) => (
            <button
              key={comment.id}
              type="button"
              onClick={() => onSeek(comment.timeSec)}
              className="block w-full text-left text-xs text-slate-300 hover:text-slate-100"
            >
              <span className="mr-2 text-[#ff9f1c]">[{formatTime(comment.timeSec)}]</span>
              {comment.text}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Mixer({ project, onChange }: MixerProps) {
  const reverbReturnId = getReturnIdByEffect(project, 'reverb');
  const delayReturnId = getReturnIdByEffect(project, 'delay');

  const audioRefs = useRef<Record<string, HTMLAudioElement | null>>({});
  const trackNodesRef = useRef<Record<string, TrackAudioNodes>>({});
  const fxNodesRef = useRef<FxNodes | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [audioWarning, setAudioWarning] = useState<string | null>(null);
  const [forceNativePlayback, setForceNativePlayback] = useState(true);

  const duration = useMemo(() => {
    const byStem = project.tracks.map((track) => track.stem.durationSec || 0);
    const byAudio = Object.values(durations);
    const merged = [...byStem, ...byAudio];
    if (!merged.length) return 0;
    return Math.max(...merged);
  }, [durations, project.tracks]);

  useEffect(() => {
    if (forceNativePlayback) return;

    const context = getAudioContext();
    if (!context) return;

    if (!fxNodesRef.current) {
      const master = context.createGain();
      master.gain.value = 1;
      master.connect(context.destination);

      const convolver = context.createConvolver();
      convolver.buffer = createImpulseResponse(context, 2.2);
      const reverbWet = context.createGain();
      reverbWet.gain.value = 1.0;
      convolver.connect(reverbWet);
      reverbWet.connect(master);

      const delayNode = context.createDelay(2.0);
      delayNode.delayTime.value = 0.33;
      const delayFeedback = context.createGain();
      delayFeedback.gain.value = 0.52;
      delayNode.connect(delayFeedback);
      delayFeedback.connect(delayNode);
      const delayWet = context.createGain();
      delayWet.gain.value = 0.95;
      delayNode.connect(delayWet);
      delayWet.connect(master);

      fxNodesRef.current = {
        master,
        convolver,
        reverbWet,
        delayWet,
        delayFeedback,
        delayNode
      };
    }

    for (const track of project.tracks) {
      const audioEl = audioRefs.current[track.id];
      if (!audioEl) continue;
      if (trackNodesRef.current[track.id]) continue;

      try {
        const source = context.createMediaElementSource(audioEl);
        const gain = context.createGain();
        const panner = context.createStereoPanner();
        const reverbSend = context.createGain();
        const delaySend = context.createGain();

        const fx = fxNodesRef.current;
        if (!fx) continue;

        source.connect(gain);
        gain.connect(panner);
        panner.connect(fx.master);

        panner.connect(reverbSend);
        reverbSend.connect(fx.convolver);
        panner.connect(delaySend);
        delaySend.connect(fx.delayNode);

        trackNodesRef.current[track.id] = { source, gain, panner, reverbSend, delaySend };
      } catch {
        setAudioWarning('Advanced pan/reverb/delay processing unavailable for current track source. Falling back to basic playback.');
      }
    }

    return () => {
      // Keep context alive for session; no teardown on each render.
    };
  }, [project.tracks, forceNativePlayback]);

  useEffect(() => {
    for (const track of project.tracks) {
      const el = audioRefs.current[track.id];
      const nodes = trackNodesRef.current[track.id];
      if (forceNativePlayback) {
        // If a MediaElementSource exists, audio is graph-routed; keep graph audible here.
        if (el) {
          el.volume = 1;
          el.muted = false;
        }
        if (nodes) {
          nodes.gain.gain.value = track.mute ? 0 : clamp(track.volume, 0, 1.2);
          nodes.panner.pan.value = 0;
          nodes.reverbSend.gain.value = 0;
          nodes.delaySend.gain.value = 0;
        }
        continue;
      }

      if (!nodes) {
        // Fallback mode: no WebAudio graph available for this track.
        if (el) {
          el.volume = clamp(track.volume, 0, 1);
          el.muted = track.mute;
        }
        continue;
      }

      // Graph mode: silence native element and use processed output only.
      if (el) {
        // Keep source level at unity; MediaElementSource is affected by element volume.
        el.volume = 1;
        el.muted = false;
      }

      const reverbAmount = reverbReturnId ? track.sends[reverbReturnId] ?? 0 : 0;
      const delayAmount = delayReturnId ? track.sends[delayReturnId] ?? 0 : 0;

      nodes.gain.gain.value = track.mute ? 0 : clamp(track.volume, 0, 1.2);
      nodes.panner.pan.value = clamp(track.pan, -1, 1);
      nodes.reverbSend.gain.value = clamp(reverbAmount * 1.8, 0, 1.8);
      nodes.delaySend.gain.value = clamp(delayAmount * 1.8, 0, 1.8);
    }
  }, [project.tracks, reverbReturnId, delayReturnId, forceNativePlayback]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      const activeTimes = project.tracks
        .map((track) => audioRefs.current[track.id]?.currentTime ?? 0)
        .filter((value) => Number.isFinite(value));
      if (activeTimes.length > 0) {
        setCurrentTime(Math.max(...activeTimes));
      }
    }, 120);

    return () => window.clearInterval(timer);
  }, [isPlaying, project.tracks]);

  const syncTime = (timeSec: number) => {
    const safe = Math.max(0, timeSec);
    setCurrentTime(safe);
    for (const track of project.tracks) {
      const el = audioRefs.current[track.id];
      if (!el) continue;
      el.currentTime = safe;
    }
  };

  const playAll = async () => {
    const context = getAudioContext();
    if (context?.state === 'suspended') {
      await context.resume();
    }

    const jobs = project.tracks.map(async (track) => {
      const el = audioRefs.current[track.id];
      if (!el) return;
      el.currentTime = currentTime;
      try {
        await el.play();
      } catch {
        // Ignore autoplay rejection.
      }
    });

    await Promise.all(jobs);
    const anyPlaying = project.tracks.some((track) => {
      const el = audioRefs.current[track.id];
      return Boolean(el && !el.paused);
    });
    setIsPlaying(anyPlaying);
    if (!anyPlaying) {
      setAudioWarning('Playback blocked. Click Play again after interacting with the page, or check browser media permissions.');
      return;
    }

    // Auto-failover: if playback does not advance, switch to basic native mode.
    const before = project.tracks
      .map((track) => audioRefs.current[track.id]?.currentTime ?? 0)
      .reduce((max, value) => Math.max(max, value), 0);

    window.setTimeout(() => {
      const after = project.tracks
        .map((track) => audioRefs.current[track.id]?.currentTime ?? 0)
        .reduce((max, value) => Math.max(max, value), 0);

      if (after <= before + 0.01) {
        setForceNativePlayback(true);
        setAudioWarning('Switched to basic playback mode so audio is audible. Pan/reverb/delay may be limited.');
      }
    }, 700);
  };

  const pauseAll = () => {
    for (const track of project.tracks) {
      const el = audioRefs.current[track.id];
      if (el) el.pause();
    }
    setIsPlaying(false);
  };

  const stopAll = () => {
    pauseAll();
    syncTime(0);
  };

  const setTrack = (track: MixerTrack) => {
    onChange({
      ...project,
      tracks: project.tracks.map((item) => (item.id === track.id ? track : item))
    });
  };

  const addComment = (trackId: string, text: string, timeSec: number) => {
    onChange({
      ...project,
      tracks: project.tracks.map((track) =>
        track.id === trackId
          ? {
              ...track,
              comments: [
                ...(track.comments ?? []),
                {
                  id: `comment_${Math.random().toString(36).slice(2, 8)}`,
                  timeSec,
                  text,
                  createdAt: Date.now()
                }
              ]
            }
          : track
      )
    });
  };

  return (
    <section className="ableton-panel rounded-sm p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-slate-400">Simple Mixer</p>
          <h2 className="text-lg font-semibold text-slate-100">{project.name}</h2>
        </div>

        <div className="flex items-center gap-2">
          {!isPlaying ? (
            <button type="button" onClick={() => void playAll()} className="rounded-sm border border-[#777] bg-[#333] px-3 py-1 text-xs text-slate-100">
              Play All
            </button>
          ) : (
            <button type="button" onClick={pauseAll} className="rounded-sm border border-[#777] bg-[#333] px-3 py-1 text-xs text-slate-100">
              Pause
            </button>
          )}
          <button type="button" onClick={stopAll} className="rounded-sm border border-[#777] bg-[#333] px-3 py-1 text-xs text-slate-100">
            Stop
          </button>
          <button
            type="button"
            onClick={() => setForceNativePlayback((current) => !current)}
            className={`rounded-sm border px-3 py-1 text-xs ${
              forceNativePlayback
                ? 'border-amber-400 bg-amber-400/20 text-amber-100'
                : 'border-[#777] bg-[#333] text-slate-100'
            }`}
          >
            {forceNativePlayback ? 'Basic On' : 'Basic Off (FX)'}
          </button>
        </div>
      </div>
      {audioWarning ? (
        <p className="mb-2 rounded-sm border border-amber-600/50 bg-amber-400/10 px-2 py-1 text-xs text-amber-200">
          {audioWarning}
        </p>
      ) : null}
      {forceNativePlayback ? (
        <p className="mb-2 rounded-sm border border-slate-600/60 bg-slate-700/20 px-2 py-1 text-xs text-slate-300">
          Basic mode is active. Pan/Reverb/Delay FX are bypassed until you switch to <strong>Basic Off (FX)</strong>.
        </p>
      ) : null}

      <div className="mb-3 rounded-sm border border-[#555] bg-[#242424] p-2">
        <div className="flex items-center gap-3 text-xs text-slate-300">
          <span>{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.01}
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => syncTime(Number.parseFloat(event.target.value))}
            className="w-full"
          />
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      <div className="space-y-2">
        {project.tracks.length === 0 ? <p className="text-sm text-slate-500">No tracks in this project.</p> : null}
        {project.tracks.map((track) => (
          <div key={track.id}>
            <audio
              ref={(node) => {
                audioRefs.current[track.id] = node;
              }}
              src={track.stem.downloadURL}
              preload="auto"
              onLoadedMetadata={(event) => {
                const nextDuration = event.currentTarget.duration;
                if (Number.isFinite(nextDuration) && nextDuration > 0) {
                  setDurations((current) => ({ ...current, [track.id]: nextDuration }));
                }
              }}
              onEnded={() => {
                const allEnded = project.tracks.every((item) => {
                  const el = audioRefs.current[item.id];
                  if (!el) return true;
                  return el.ended || el.currentTime >= (el.duration || 0);
                });
                if (allEnded) setIsPlaying(false);
              }}
            />
            <TrackRow
              track={track}
              reverbReturnId={reverbReturnId}
              delayReturnId={delayReturnId}
              currentTime={currentTime}
              trackDuration={track.stem.durationSec || durations[track.id] || duration}
              onSeek={syncTime}
              onChange={setTrack}
              onAddComment={addComment}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
