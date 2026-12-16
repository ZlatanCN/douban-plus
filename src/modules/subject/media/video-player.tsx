import { useCallback, useEffect, useRef, useState } from "preact/hooks";

import { IconPlay } from "@/shared/components/common/icons";
import { LoadingSpinner } from "@/shared/components/common/loading-spinner";
import { SafeImage } from "@/shared/components/common/safe-image";
import { ModalCloseButton } from "@/shared/components/modal";
import { useModalClose } from "@/shared/components/modal/modal-close-context";

type VideoPlayerProps = {
  acquisitionFailed: boolean;
  showClose?: boolean;
  poster: string;
  src: string | undefined;
  title: string;
  trailerHref?: string;
};

const clockTime = (seconds: number): string => {
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  return `${minutes}:${String(total % 60).padStart(2, "0")}`;
};

const VideoPlaybackStatus = ({
  failed,
  trailerHref,
  waiting,
}: {
  failed: boolean;
  trailerHref?: string | undefined;
  waiting: boolean;
}) => {
  if (failed) {
    return (
      <div class="atv-video-player-error">
        <p>视频暂时无法播放</p>
        {trailerHref ? (
          <a href={trailerHref} rel="noopener noreferrer" target="_blank">
            在豆瓣打开
          </a>
        ) : null}
      </div>
    );
  }
  return waiting ? (
    <output class="atv-video-player-buffering">
      <LoadingSpinner size="media" />
      <span class="atv-sr-only">正在缓冲视频</span>
    </output>
  ) : null;
};

const VideoPlayerHeader = ({
  showClose,
  title,
}: {
  showClose: boolean;
  title: string;
}) => {
  const close = useModalClose();
  return (
    <div class="atv-video-player-header">
      <div class="atv-video-player-title">{title}</div>
      {showClose ? (
        <ModalCloseButton
          ariaLabel="关闭视频"
          className="atv-video-player-close"
          onClick={close}
        />
      ) : null}
    </div>
  );
};

const VideoPlaybackOverlay = ({
  label,
  onClick,
  paused,
  waiting,
}: {
  label: string;
  onClick: () => void;
  paused: boolean;
  waiting: boolean;
}) => (
  <button
    aria-label={label}
    class="atv-video-player-screen"
    data-paused={paused}
    onClick={onClick}
    type="button"
  >
    {paused && !waiting ? (
      <span>
        <IconPlay />
      </span>
    ) : null}
  </button>
);

const VideoPlayer = ({
  acquisitionFailed,
  showClose = true,
  poster,
  src,
  title,
  trailerHref,
}: VideoPlayerProps) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const idleTimer = useRef<number | undefined>(undefined);
  const [playing, setPlaying] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [audio, setAudio] = useState({ muted: false, volume: 1 });
  const [fullscreen, setFullscreen] = useState(false);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [frameReady, setFrameReady] = useState(false);
  const failed = acquisitionFailed || mediaFailed;

  const showControls = useCallback((): void => {
    setControlsVisible(true);
    window.clearTimeout(idleTimer.current);
    // eslint-disable-next-line react/immutability -- Pointer activity replaces the pending hide timer.
    idleTimer.current = window.setTimeout(
      () => setControlsVisible(false),
      2400
    );
  }, []);

  useEffect(() => {
    const syncFullscreen = (): void =>
      setFullscreen(document.fullscreenElement === frameRef.current);
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      window.clearTimeout(idleTimer.current);
    };
  }, []);

  const togglePlayback = (): void => {
    const video = videoRef.current;
    if (!video || !src) {
      return;
    }
    showControls();
    if (video.paused) {
      void video.play().catch(() => setPlaying(false));
    } else {
      video.pause();
    }
  };

  const toggleFullscreen = async (): Promise<void> => {
    const frame = frameRef.current;
    try {
      if (fullscreen) {
        await document.exitFullscreen();
      } else if (document.fullscreenEnabled && frame?.requestFullscreen) {
        await frame.requestFullscreen();
      } else {
        const video = videoRef.current as
          | (HTMLVideoElement & {
              webkitEnterFullscreen?: () => void;
            })
          | null;
        video?.webkitEnterFullscreen?.();
      }
    } catch {
      showControls();
    }
  };

  const playbackLabel = playing ? "暂停" : "播放";
  const muted = audio.muted || audio.volume === 0;
  const muteLabel = muted ? "取消静音" : "静音";
  const fullscreenLabel = fullscreen ? "退出全屏" : "全屏";
  const readProgress = (video: HTMLVideoElement): void => {
    setElapsed(video.currentTime);
    setDuration(Number.isFinite(video.duration) ? video.duration : 0);
  };

  return (
    <div
      class="atv-video-player"
      data-controls-visible={!playing || waiting || controlsVisible}
      onPointerMove={showControls}
      ref={frameRef}
    >
      {!frameReady || failed ? (
        <SafeImage
          alt=""
          className="atv-video-poster"
          fallback={null}
          loading="eager"
          src={poster}
        />
      ) : null}
      {/* Douban trailer embeds do not expose caption tracks. */}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        autoplay
        class="atv-modal-video"
        onCanPlay={(event) => {
          if (event.currentTarget.paused) {
            setWaiting(false);
          }
        }}
        onDurationChange={(event) => readProgress(event.currentTarget)}
        onEnded={() => {
          setPlaying(false);
          setWaiting(false);
        }}
        onError={() => {
          setMediaFailed(true);
          setPlaying(false);
          setWaiting(false);
        }}
        onLoadedData={() => setFrameReady(true)}
        onLoadedMetadata={(event) => readProgress(event.currentTarget)}
        onPause={() => {
          setPlaying(false);
          setWaiting(false);
        }}
        onPlay={(event) => {
          const needsBuffer =
            event.currentTarget.readyState < HTMLMediaElement.HAVE_FUTURE_DATA;
          setPlaying(true);
          setWaiting((current) => current || needsBuffer);
          showControls();
        }}
        onPlaying={() => setWaiting(false)}
        onTimeUpdate={(event) => setElapsed(event.currentTarget.currentTime)}
        onVolumeChange={(event) => {
          const { muted: isMuted, volume } = event.currentTarget;
          setAudio({ muted: isMuted, volume });
        }}
        onWaiting={(event) => setWaiting(!event.currentTarget.paused)}
        playsinline
        ref={videoRef}
        src={src}
      />
      <VideoPlaybackStatus
        failed={failed}
        trailerHref={trailerHref}
        waiting={waiting}
      />
      <VideoPlayerHeader showClose={showClose} title={title} />
      {src && !failed ? (
        <>
          <VideoPlaybackOverlay
            label={playbackLabel}
            onClick={togglePlayback}
            paused={!playing}
            waiting={waiting}
          />
          <div class="atv-video-player-controls">
            <input
              aria-label="播放进度"
              aria-valuetext={`${clockTime(elapsed)} / ${clockTime(duration)}`}
              class="atv-video-player-seek"
              disabled={duration <= 0}
              max={duration || 1}
              min={0}
              onInput={(event) => {
                const video = videoRef.current;
                if (video && duration > 0) {
                  video.currentTime = event.currentTarget.valueAsNumber;
                  setElapsed(video.currentTime);
                  showControls();
                }
              }}
              step="0.1"
              style={{
                "--atv-video-progress": `${duration > 0 ? (elapsed / duration) * 100 : 0}%`,
              }}
              type="range"
              value={Math.min(elapsed, duration)}
            />
            <div class="atv-video-player-actions">
              <button
                aria-label={playbackLabel}
                class="atv-modal-icon-button"
                disabled={failed}
                onClick={togglePlayback}
                title={playbackLabel}
                type="button"
              >
                {playing ? (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="currentColor"
                  >
                    <path d="M4 3h3v10H4zm5 0h3v10H9z" />
                  </svg>
                ) : (
                  <IconPlay />
                )}
              </button>
              <span class="atv-video-player-time">
                {clockTime(elapsed)}
                <span> / </span>
                {clockTime(duration)}
              </span>
              <div class="atv-video-player-audio">
                <button
                  aria-label={muteLabel}
                  class="atv-modal-icon-button"
                  onClick={() => {
                    const video = videoRef.current;
                    if (video) {
                      if (video.volume === 0) {
                        video.volume = 1;
                      }
                      video.muted = !muted;
                    }
                  }}
                  title={muteLabel}
                  type="button"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  >
                    <path d="M3 8h3l4-3v10l-4-3H3z" />
                    {muted ? (
                      <path d="m13 8 4 4m0-4-4 4" />
                    ) : (
                      <path d="M13 7a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10" />
                    )}
                  </svg>
                </button>
                <input
                  aria-label="音量"
                  class="atv-video-player-volume"
                  max={1}
                  min={0}
                  onInput={(event) => {
                    const video = videoRef.current;
                    if (video) {
                      video.volume = event.currentTarget.valueAsNumber;
                      video.muted = false;
                    }
                  }}
                  step="0.05"
                  style={{
                    "--atv-video-progress": `${muted ? 0 : audio.volume * 100}%`,
                  }}
                  type="range"
                  value={muted ? 0 : audio.volume}
                />
              </div>
              <button
                aria-label={fullscreenLabel}
                class="atv-modal-icon-button"
                onClick={toggleFullscreen}
                title={fullscreenLabel}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                >
                  {fullscreen ? (
                    <path d="M8 3v5H3m9-5v5h5M8 17v-5H3m9 5v-5h5" />
                  ) : (
                    <path d="M8 4H4v4m8-4h4v4m-8 8H4v-4m8 4h4v-4" />
                  )}
                </svg>
              </button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
};

export { VideoPlayer };
