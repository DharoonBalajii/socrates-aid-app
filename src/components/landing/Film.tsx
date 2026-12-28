import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import poster from '@/assets/film/stempal-film-poster.webp';
import large from '@/assets/film/stempal-film.mp4';
import small from '@/assets/film/stempal-film-small.mp4';

const matches = (query: string) => window.matchMedia(query).matches;

type FilmVideo = HTMLVideoElement & { webkitDisplayingFullscreen?: boolean };

// Full screen and picture-in-picture are still being watched, wherever the page is scrolled to.
const watchedElsewhere = (v: FilmVideo) =>
  document.fullscreenElement === v || document.pictureInPictureElement === v || v.webkitDisplayingFullscreen === true;

/** The launch film. It loops silently while it is on screen, and starts over with sound when asked. */
export const Film = () => {
  const video = useRef<FilmVideo>(null);
  const [withSound, setWithSound] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [src] = useState(() => (matches('(max-width: 768px)') ? small : large));
  // Whether the film should be running whenever it is on screen.
  const wanted = useRef(false);
  const scrolledAway = useRef(false);

  const play = useCallback(() => {
    // A browser may refuse (low power mode, for one). The still and the buttons stay.
    video.current?.play().catch(() => setPlaying(false));
  }, []);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = true; // React does not write the attribute, and without it browsers block autoplay
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    wanted.current = !matches('(prefers-reduced-motion: reduce)') && !saveData;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.intersectionRatio >= 0.4) {
          if (wanted.current) play();
        } else if (!v.paused && !watchedElsewhere(v)) {
          scrolledAway.current = true;
          v.pause();
        }
      },
      { threshold: [0, 0.4] },
    );
    observer.observe(v);
    return () => observer.disconnect();
  }, [play]);

  const startWithSound = () => {
    const v = video.current;
    if (!v) return;
    v.currentTime = 0;
    v.muted = false;
    v.volume = 1;
    wanted.current = true;
    setWithSound(true);
    play();
  };

  const togglePreview = () => {
    wanted.current = !playing;
    if (playing) video.current?.pause();
    else play();
  };

  return (
    <div className="overflow-hidden rounded-2xl bg-board text-board-foreground shadow-[0_24px_50px_-28px_hsl(160_60%_8%/0.5)] sm:rounded-3xl">
      <video
        ref={video}
        src={src}
        poster={poster}
        width={1920}
        height={1080}
        preload="none"
        playsInline
        loop={!withSound}
        controls={withSound}
        onClick={withSound ? undefined : startWithSound}
        onPlay={() => {
          setPlaying(true);
          wanted.current = true;
          scrolledAway.current = false;
        }}
        onPause={() => {
          setPlaying(false);
          // Paused with the player's own controls, or finished: do not start it again by scrolling.
          if (withSound && !scrolledAway.current) wanted.current = false;
        }}
        aria-label="The StemPal film: a student works out an integral by answering the tutor’s questions, and a teacher sees what the class is stuck on."
        className={`block aspect-video h-auto w-full ${withSound ? '' : 'cursor-pointer'}`}
      />
      <div className="flex items-center justify-between gap-3 p-3 sm:p-4">
        <Button onClick={startWithSound} className="h-12 rounded-xl bg-white px-5 text-base font-semibold text-board hover:bg-white/90">
          {withSound ? <RotateCcw aria-hidden /> : <Volume2 aria-hidden />}
          {withSound ? 'Start again' : 'Watch with sound'}
        </Button>
        {!withSound && (
          <Button
            onClick={togglePreview}
            aria-label={playing ? 'Pause the film' : 'Play the film without sound'}
            className="h-12 w-12 shrink-0 rounded-xl bg-board-raised p-0 hover:bg-board-raised/70"
          >
            {playing ? <Pause aria-hidden /> : <Play aria-hidden />}
          </Button>
        )}
      </div>
    </div>
  );
};
