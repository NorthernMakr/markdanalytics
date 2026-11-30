// HTML5 video tracking.
//
// GA4's enhanced measurement only tracks embedded YouTube players, so a
// self-hosted <video> needs its events pushed by hand. Names follow GA4's
// video events so GTM triggers look the same as for YouTube:
//   dataLayer: video_start, video_progress (10/25/50/75/90), video_complete,
//              plus custom video_pause and video_seek
// Adobe gets matching events with a media object:
//   adobeDataLayer: media start, media milestone, media complete,
//                   media pause, media seek
// Every video event also carries the video's descriptive fields, all English: GA4 video_name,
// video_id, video_author, video_subject, video_publish_date (next to video_title); Adobe
// media.producerName, media.author, media.subject, media.publishDate (next to media.name, media.id).
// media.milestone is the percent reached: 10, 25, 50, 75, 90 on "media milestone" and 100 on "media complete".
// media.secondsWatched is the seconds of real playback since the last start, milestone, pause or complete
// (a jump with the seek bar is not counted); it is left out when it rounds to 0.
import { ga4, adobe } from './lab';

const MILESTONES = [10, 25, 50, 75, 90];

export function trackVideo(video: HTMLVideoElement) {
  const meta = {
    id: video.dataset.videoId ?? video.currentSrc,
    title: video.dataset.videoTitle ?? document.title,
    url: video.currentSrc || video.src,
    // Descriptive fields, English on every page (set in the story template)
    name: video.dataset.videoName,
    author: video.dataset.videoAuthor,
    subject: video.dataset.videoSubject,
    published: video.dataset.videoPublished,
  };
  const fired = new Set<number>();
  let started = false;
  let completed = false;
  let seeking = false;

  // Seconds actually played since the last video event that reports them. timeupdate fires about four
  // times a second while playing; a bigger step (the seek bar, the test jumping ahead) is not playback.
  let watched = 0;
  let lastTime: number | null = null;
  const takeSeconds = () => {
    const whole = Math.round(watched);
    watched -= whole; // keep the fraction for the next event, so the totals add up
    return whole;
  };

  const ga4Base = () => ({
    video_provider: 'html5',
    video_title: meta.title,
    video_url: meta.url,
    video_duration: Math.round(video.duration || 0),
    video_current_time: Math.round(video.currentTime),
    video_percent: video.duration ? Math.round((video.currentTime / video.duration) * 100) : 0,
    ...(meta.name ? { video_name: meta.name } : {}),
    video_id: meta.id,
    ...(meta.author ? { video_author: meta.author } : {}),
    ...(meta.subject ? { video_subject: meta.subject } : {}),
    ...(meta.published ? { video_publish_date: meta.published } : {}),
  });
  const adobeMedia = (extra: Record<string, unknown> = {}) => ({
    media: {
      id: meta.id, name: meta.title, player: 'html5', streamType: 'video',
      length: Math.round(video.duration || 0), playhead: Math.round(video.currentTime),
      ...(meta.name ? { producerName: meta.name } : {}),
      ...(meta.author ? { author: meta.author } : {}),
      ...(meta.subject ? { subject: meta.subject } : {}),
      ...(meta.published ? { publishDate: meta.published } : {}),
      ...extra,
    },
  });
  /** Adds secondsWatched (only when 1 or more) to events that report it: start, milestone, pause, complete. */
  const withSeconds = (extra: Record<string, unknown> = {}) => {
    const sec = takeSeconds();
    return adobeMedia(sec > 0 ? { secondsWatched: sec, ...extra } : extra);
  };

  video.addEventListener('play', () => {
    if (!started) {
      started = true;
      ga4({ event: 'video_start', ...ga4Base() });
      adobe({ event: 'media start', ...withSeconds() });
    }
  });

  video.addEventListener('timeupdate', () => {
    const now = video.currentTime;
    if (lastTime !== null && !video.paused && !seeking) {
      const step = now - lastTime;
      if (step > 0 && step < 1.5) watched += step;
    }
    lastTime = now;
  });

  video.addEventListener('timeupdate', () => {
    if (!video.duration || seeking) return;
    const pct = (video.currentTime / video.duration) * 100;
    for (const m of MILESTONES) {
      if (pct >= m && !fired.has(m)) {
        fired.add(m);
        ga4({ event: 'video_progress', ...ga4Base(), video_percent: m });
        adobe({ event: 'media milestone', ...withSeconds({ milestone: m }) });
      }
    }
  });

  video.addEventListener('pause', () => {
    // Browsers fire 'pause' right before 'ended'; skip that one.
    if (video.ended || !started) return;
    ga4({ event: 'video_pause', ...ga4Base() });
    adobe({ event: 'media pause', ...withSeconds() });
  });

  video.addEventListener('seeking', () => { seeking = true; });
  video.addEventListener('seeked', () => {
    seeking = false;
    if (!started) return;
    ga4({ event: 'video_seek', ...ga4Base() });
    adobe({ event: 'media seek', ...adobeMedia() });
  });

  video.addEventListener('ended', () => {
    if (completed) return;
    completed = true;
    ga4({ event: 'video_complete', ...ga4Base(), video_percent: 100 });
    adobe({ event: 'media complete', ...withSeconds({ milestone: 100 }) });
  });
}
