import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Pause, Mic, Download } from 'lucide-react';

const SPEEDS = [1, 1.5, 2];

function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export default function WhatsAppAudioPlayer({
  src,
  downloadUrl,
  seed = 1,
  isOutbound = false,
}) {
  const audioRef = useRef(null);
  const trackRef = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speedIdx, setSpeedIdx] = useState(0);

  const bars = useMemo(() => {
    const arr = [];
    let s = Number(seed || 1) * 97 + 13;
    for (let i = 0; i < 28; i += 1) {
      s = (s * 1103515245 + 12345) & 0x7fffffff;
      arr.push(24 + (s % 76));
    }
    return arr;
  }, [seed]);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return undefined;

    const onLoaded = () => {
      if (Number.isFinite(el.duration)) setDuration(el.duration);
    };
    const onTime = () => {
      setCurrentTime(el.currentTime || 0);
      if (Number.isFinite(el.duration) && el.duration > 0) {
        setDuration(el.duration);
      }
    };
    const onEnded = () => {
      setPlaying(false);
      setCurrentTime(0);
    };
    const onPause = () => setPlaying(false);
    const onPlay = () => setPlaying(true);

    el.addEventListener('loadedmetadata', onLoaded);
    el.addEventListener('durationchange', onLoaded);
    el.addEventListener('timeupdate', onTime);
    el.addEventListener('ended', onEnded);
    el.addEventListener('pause', onPause);
    el.addEventListener('play', onPlay);

    return () => {
      el.removeEventListener('loadedmetadata', onLoaded);
      el.removeEventListener('durationchange', onLoaded);
      el.removeEventListener('timeupdate', onTime);
      el.removeEventListener('ended', onEnded);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('play', onPlay);
    };
  }, [src]);

  function togglePlay() {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
    } else {
      el.play().catch(() => {});
    }
  }

  function cycleSpeed() {
    const nextIdx = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(nextIdx);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEEDS[nextIdx];
    }
  }

  function handleSeek(e) {
    const el = audioRef.current;
    const bar = trackRef.current;
    if (!el || !bar || !duration) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
  }

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="flex items-center gap-2.5 w-[245px] sm:w-[290px] pt-1 pb-0.5 px-1 select-none">
      <audio ref={audioRef} src={src} preload="metadata" />

      <button
        type="button"
        onClick={togglePlay}
        className="h-9 w-9 rounded-full flex items-center justify-center shrink-0 text-slate-600 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
        aria-label={playing ? 'Pause voice message' : 'Play voice message'}
      >
        {playing ? (
          <Pause size={19} fill="currentColor" />
        ) : (
          <Play size={19} fill="currentColor" className="ml-0.5" />
        )}
      </button>

      <div className="flex-1 min-w-0 pt-1">
        <div
          ref={trackRef}
          onClick={handleSeek}
          className="relative h-6 flex items-center gap-[2.5px] cursor-pointer"
          title="Click to seek"
        >
          {bars.map((heightPct, i) => {
            const active = i / bars.length <= progress;
            return (
              <span
                key={i}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-colors ${
                  active
                    ? 'bg-emerald-600 dark:bg-sky-400'
                    : isOutbound
                    ? 'bg-slate-500/35 dark:bg-white/30'
                    : 'bg-slate-400/45 dark:bg-zinc-600'
                }`}
              />
            );
          })}
          <span
            style={{ left: `calc(${progress * 100}% - 5px)` }}
            className="absolute top-1/2 -translate-y-1/2 h-2.5 w-2.5 rounded-full bg-emerald-600 dark:bg-sky-400 shadow-xs pointer-events-none"
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-white/65 mt-0.5">
          <span className="tabular-nums">
            {playing || currentTime > 0
              ? formatDuration(currentTime)
              : formatDuration(duration)}
          </span>
          {downloadUrl && (
            <a
              href={downloadUrl}
              download
              onClick={(e) => e.stopPropagation()}
              className="hover:text-slate-900 dark:hover:text-white transition-colors"
              title="Download audio"
            >
              <Download size={12} />
            </a>
          )}
        </div>
      </div>

      {playing || speedIdx > 0 ? (
        <button
          type="button"
          onClick={cycleSpeed}
          className="h-6 px-2 rounded-full bg-black/10 dark:bg-white/15 text-[11px] font-bold text-slate-800 dark:text-white shrink-0 cursor-pointer tabular-nums"
          title="Playback speed"
        >
          {SPEEDS[speedIdx]}×
        </button>
      ) : (
        <div className="h-9 w-9 rounded-full bg-emerald-500/15 dark:bg-emerald-400/20 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
          <Mic size={16} />
        </div>
      )}
    </div>
  );
}
