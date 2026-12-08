// The hero's product window: a short motion video of the whole workflow (search → ads → leads → export),
// made in Remotion (~/apps/fblf-video). It plays muted and loops while it is on screen; visitors who prefer
// less motion see the still picture and can press play.
import { useEffect, useRef, useState } from 'react';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';

const SRC = '/video/workflow.mp4';
const POSTER = '/video/workflow-poster.jpg';

export default function HeroVideo() {
  const box = useRef(null);
  const vid = useRef(null);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const r = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    setReduced(r);
    if (r || !('IntersectionObserver' in window)) return undefined;
    // play only while it is on screen
    const io = new IntersectionObserver(
      ([e]) => {
        const v = vid.current;
        if (!v) return;
        if (e.isIntersecting) v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.25 },
    );
    if (box.current) io.observe(box.current);
    return () => io.disconnect();
  }, []);

  // sound on: start again from the top so the sound effects line up from the beginning
  const sound = () => {
    const v = vid.current;
    if (!v) return;
    const next = !muted;
    v.muted = next;
    setMuted(next);
    if (!next) {
      v.currentTime = 0;
      v.play().catch(() => {});
    }
  };

  const toggle = () => {
    const v = vid.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  return (
    <div ref={box} className="relative">
      <div className="relative rounded-[28px] border border-white/70 bg-white/50 p-2 shadow-[0_40px_100px_-40px_rgba(76,52,200,.55)] backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.04] sm:p-3">
        <div className="overflow-hidden rounded-[20px] border border-slate-200/80 bg-white dark:border-white/10 dark:bg-[#0f0e1d]">
          <div className="group relative aspect-video bg-[#f3efff]">
            <video
              ref={vid}
              className="h-full w-full object-cover"
              src={SRC}
              poster={POSTER}
              muted
              loop
              playsInline
              preload="metadata"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              aria-label="How FB Lead Finder works: type a keyword and a country, it reads the Meta Ad Library, lists every advertiser with their phone, WhatsApp and email, and sends them to Google Sheets"
            />
            <button
              type="button"
              onClick={sound}
              aria-pressed={!muted}
              className={
                'absolute bottom-3 left-3 inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-semibold text-white backdrop-blur transition ' +
                (muted ? 'bg-gradient-to-r from-indigo-600 to-violet-600 shadow-lg shadow-indigo-600/30 hover:brightness-110' : 'bg-slate-900/70 hover:bg-slate-900')
              }
            >
              {muted ? <VolumeX className="h-4 w-4" aria-hidden="true" /> : <Volume2 className="h-4 w-4" aria-hidden="true" />}
              {muted ? 'Sound on' : 'Sound off'}
            </button>
            <button
              type="button"
              onClick={toggle}
              aria-label={playing ? 'Pause the video' : 'Play the video'}
              className={
                'absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-900/70 text-white backdrop-blur transition hover:bg-slate-900 ' +
                (playing && !reduced ? 'opacity-0 focus:opacity-100 group-hover:opacity-100' : 'opacity-100')
              }
            >
              {playing ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4 translate-x-px" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
