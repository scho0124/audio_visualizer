import { useEffect, useRef, useState } from "react";
import {
  loginWithSpotify,
  handleSpotifyCallback,
  getAccessToken,
  playSpotify,
  pauseSpotify,
  nextSpotify,
  previousSpotify,
  seekSpotify,
  getPlaybackState,
  getAudioAnalysis,
} from "./spotify";
import "./App.css";

const BAR_COUNT = 40;
const PARTICLE_COUNT = 36;
const SNAKE_COUNT = 26;
const SWIRL_COUNT = 18;
const RING_COUNT = 8;

const KEY_NAMES = [
  "C",
  "C♯ / D♭",
  "D",
  "D♯ / E♭",
  "E",
  "F",
  "F♯ / G♭",
  "G",
  "G♯ / A♭",
  "A",
  "A♯ / B♭",
  "B",
];

function Visualizer({ fullscreen = false, type = "bars" }) {
  return (
    <div
      className={`visualizer visualizer-${type} ${
        fullscreen ? "fullscreen-visual" : ""
      }`}
    >
      {type === "bars" && (
        <div className="bars">
          {Array.from({ length: BAR_COUNT }).map((_, index) => (
            <span
              key={index}
              className="bar"
              style={{
                "--bar-index": index,
                "--bar-value": `var(--bar-${index}, 0.06)`,
              }}
            />
          ))}
        </div>
      )}

      {type === "rings" && (
        <div className="rings">
          {Array.from({ length: RING_COUNT }).map((_, index) => (
            <span
              key={index}
              style={{
                "--i": index,
                "--bar-value": `var(--bar-${index * 4}, 0.06)`,
              }}
            />
          ))}
        </div>
      )}

      {type === "swirls" && (
        <div className="swirls">
          {Array.from({ length: SWIRL_COUNT }).map((_, index) => (
            <span
              key={index}
              style={{
                "--i": index,
                "--bar-value": `var(--bar-${index * 2}, 0.06)`,
              }}
            />
          ))}
        </div>
      )}

      {type === "snake" && (
        <div className="snake">
          {Array.from({ length: SNAKE_COUNT }).map((_, index) => (
            <span
              key={index}
              style={{
                "--i": index,
                "--bar-value": `var(--bar-${index}, 0.06)`,
              }}
            />
          ))}
        </div>
      )}

      {type === "particles" && (
        <div className="particles">
          {Array.from({ length: PARTICLE_COUNT }).map((_, index) => (
            <span
              key={index}
              style={{
                "--i": index,
                "--x": (index * 37) % 100,
                "--bar-value": `var(--bar-${index % BAR_COUNT}, 0.06)`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function getKeyName(key, mode) {
  if (key < 0 || key > 11) return "Unknown";
  return `${KEY_NAMES[key]} ${mode === 1 ? "major" : mode === 0 ? "minor" : ""}`;
}

function SectionTimeline({ analysis, progressMs, durationMs, loading, error }) {
  const sections = analysis?.sections ?? [];
  const track = analysis?.track;
  const durationSeconds = durationMs
    ? durationMs / 1000
    : (track?.duration ?? 0);
  const progressPercent = durationMs
    ? Math.min(100, Math.max(0, (progressMs / durationMs) * 100))
    : 0;

  const activeSectionIndex = sections.findIndex((section) => {
    const currentSeconds = progressMs / 1000;
    return (
      currentSeconds >= section.start &&
      currentSeconds < section.start + section.duration
    );
  });

  const activeSection =
    activeSectionIndex >= 0 ? sections[activeSectionIndex] : null;

  if (loading) {
    return (
      <section className="section-timeline-card">
        <div className="section-timeline-header">
          <div>
            <p className="section-label">Song Map</p>
            <h3>Loading audio analysis…</h3>
          </div>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="section-timeline-card">
        <div className="section-timeline-header">
          <div>
            <p className="section-label">Song Map</p>
            <h3>Audio analysis unavailable</h3>
          </div>
        </div>
        <p className="timeline-error">{error}</p>
      </section>
    );
  }

  if (!sections.length || !durationSeconds) {
    return null;
  }

  return (
    <section className="section-timeline-card">
      <div className="section-timeline-header">
        <div>
          <p className="section-label">Song Map</p>
          <h3>
            {sections.length} sections
            {activeSectionIndex >= 0
              ? ` · Section ${activeSectionIndex + 1}`
              : ""}
          </h3>
        </div>

        {track && (
          <div className="track-analysis-stats">
            <span>{Math.round(track.tempo)} BPM</span>
            <span>{getKeyName(track.key, track.mode)}</span>
            <span>{track.time_signature}/4</span>
          </div>
        )}
      </div>

      <div className="section-timeline">
        <div
          className="timeline-playhead"
          style={{ "--playhead-position": `${progressPercent}%` }}
        />

        {sections.map((section, index) => {
          const left = (section.start / durationSeconds) * 100;
          const width = Math.max(
            (section.duration / durationSeconds) * 100,
            0.75,
          );
          const loudnessIntensity = Math.min(
            1,
            Math.max(0.16, (section.loudness + 60) / 60),
          );

          return (
            <div
              key={`${section.start}-${index}`}
              className={
                index === activeSectionIndex
                  ? "timeline-section active"
                  : "timeline-section"
              }
              title={`Section ${index + 1} · ${Math.round(
                section.tempo,
              )} BPM · ${getKeyName(section.key, section.mode)} · Loudness ${
                section.loudness
              } dB`}
              style={{
                "--section-left": `${left}%`,
                "--section-width": `${width}%`,
                "--section-intensity": loudnessIntensity.toFixed(2),
                "--section-index": index,
              }}
            />
          );
        })}
      </div>

      {activeSection && (
        <div className="active-section-details">
          <span>Now: Section {activeSectionIndex + 1}</span>
          <span>{Math.round(activeSection.tempo)} BPM</span>
          <span>{getKeyName(activeSection.key, activeSection.mode)}</span>
          <span>{activeSection.loudness.toFixed(1)} dB</span>
        </div>
      )}
    </section>
  );
}

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [track, setTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [deviceName, setDeviceName] = useState("");
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");
  const [showVisualizer, setShowVisualizer] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [visualizerType, setVisualizerType] = useState("bars");
  const [audioDevices, setAudioDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [audioReady, setAudioReady] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [progressMs, setProgressMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);
  const [audioAnalysis, setAudioAnalysis] = useState(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisError, setAnalysisError] = useState("");

  const audioContextRef = useRef(null);
  const streamRef = useRef(null);
  const animationFrameRef = useRef(null);
  const idleTimerRef = useRef(null);
  const lastCssUpdateRef = useRef(0);
  const smoothedBarsRef = useRef(Array(BAR_COUNT).fill(0.06));
  const energyHistoryRef = useRef([]);
  const lastBeatAtRef = useRef(0);
  const speedRef = useRef(1);

  const albumImage = track?.album?.images?.[0]?.url;
  const artistNames = track?.artists?.map((artist) => artist.name).join(", ");
  const trackId = track?.id;

  useEffect(() => {
    async function init() {
      try {
        if (window.location.search.includes("code=")) {
          await handleSpotifyCallback();
        }

        const loggedIn = Boolean(getAccessToken());
        setIsLoggedIn(loggedIn);

        if (loggedIn) {
          await refreshPlayback();
          await loadAudioInputs();
        }
      } catch (error) {
        setStatusMessage(error.message);
      }
    }

    init();

    return () => {
      stopVisualizerAudio();
      clearTimeout(idleTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;

    const interval = setInterval(refreshPlayback, 3000);
    return () => clearInterval(interval);
  }, [isLoggedIn]);

  useEffect(() => {
    if (!isPlaying || isSeeking || !durationMs) return;

    const interval = setInterval(() => {
      setProgressMs((value) => Math.min(value + 1000, durationMs));
    }, 1000);

    return () => clearInterval(interval);
  }, [isPlaying, isSeeking, durationMs]);

  useEffect(() => {
    if (albumImage) getAlbumColor(albumImage);
  }, [albumImage]);

  useEffect(() => {
    if (!isFullscreen) return;

    showFullscreenControls();

    return () => clearTimeout(idleTimerRef.current);
  }, [isFullscreen]);

  useEffect(() => {
    if (!trackId || !isLoggedIn) {
      setAudioAnalysis(null);
      setAnalysisError("");
      return;
    }

    let cancelled = false;

    async function loadTrackAnalysis() {
      setAnalysisLoading(true);
      setAnalysisError("");

      try {
        const data = await getAudioAnalysis(trackId);

        if (!cancelled) {
          setAudioAnalysis(data);
        }
      } catch (error) {
        if (!cancelled) {
          setAudioAnalysis(null);
          setAnalysisError(error.message);
        }
      } finally {
        if (!cancelled) {
          setAnalysisLoading(false);
        }
      }
    }

    loadTrackAnalysis();

    return () => {
      cancelled = true;
    };
  }, [trackId, isLoggedIn]);

  async function refreshPlayback() {
    try {
      const data = await getPlaybackState();

      if (!data) {
        setIsPlaying(false);
        setDeviceName("");
        setStatusMessage(
          "No active Spotify device. Start Spotify on one device first.",
        );
        return;
      }

      setTrack(data?.item ?? null);
      setIsPlaying(Boolean(data?.is_playing));
      setDeviceName(data?.device?.name ?? "");
      setProgressMs(data?.progress_ms ?? 0);
      setDurationMs(data?.item?.duration_ms ?? 0);
      setStatusMessage("");
    } catch (error) {
      setIsPlaying(false);
      setDeviceName("");
      setStatusMessage(error.message);
    }
  }

  async function runControl(action) {
    setLoading(true);
    setStatusMessage("");

    try {
      await action();
      setTimeout(refreshPlayback, 500);
    } catch (error) {
      setStatusMessage(error.message);
      refreshPlayback();
    } finally {
      setLoading(false);
    }
  }

  async function handleSeek(value) {
    const nextPosition = Number(value);

    setIsSeeking(false);
    setProgressMs(nextPosition);
    setStatusMessage("");

    try {
      await seekSpotify(nextPosition);
      setTimeout(refreshPlayback, 400);
    } catch (error) {
      setStatusMessage(error.message);
      refreshPlayback();
    }
  }

  function formatTime(ms) {
    const totalSeconds = Math.floor((ms || 0) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  }

  async function loadAudioInputs() {
    try {
      await navigator.mediaDevices.getUserMedia({ audio: true });

      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((device) => device.kind === "audioinput");

      setAudioDevices(inputs);

      const blackHole = inputs.find((device) =>
        device.label.toLowerCase().includes("blackhole"),
      );

      if (blackHole) setSelectedDeviceId(blackHole.deviceId);
    } catch {
      setStatusMessage(
        "Microphone/audio-input permission is needed for BlackHole.",
      );
    }
  }

  function stopVisualizerAudio() {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
    }

    if (audioContextRef.current) {
      audioContextRef.current.close();
    }

    animationFrameRef.current = null;
    streamRef.current = null;
    audioContextRef.current = null;
    setAudioReady(false);
  }

  async function connectVisualizerAudio() {
    stopVisualizerAudio();
    setStatusMessage("");

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: selectedDeviceId ? { exact: selectedDeviceId } : undefined,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });

      const audioContext = new AudioContext();
      const analyser = audioContext.createAnalyser();

      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.68;
      analyser.minDecibels = -88;
      analyser.maxDecibels = -8;

      const source = audioContext.createMediaStreamSource(stream);
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.frequencyBinCount);

      audioContextRef.current = audioContext;
      streamRef.current = stream;

      function getFrequencyRangeAverage(startIndex, endIndex) {
        let total = 0;
        let count = 0;

        for (let i = startIndex; i < endIndex; i++) {
          total += dataArray[i];
          count++;
        }

        return count ? total / count / 255 : 0;
      }

      function updateBeatAndSpeed(bass, mids, highs, now) {
        const energy = bass * 0.55 + mids * 0.3 + highs * 0.15;
        const history = energyHistoryRef.current;

        history.push(energy);
        if (history.length > 48) history.shift();

        const averageEnergy =
          history.reduce((sum, value) => sum + value, 0) / history.length;

        const beatDetected =
          energy > averageEnergy * 1.35 &&
          energy > 0.16 &&
          now - lastBeatAtRef.current > 180;

        document.documentElement.style.setProperty(
          "--beat",
          beatDetected ? "1" : "0",
        );

        if (beatDetected) {
          lastBeatAtRef.current = now;
        }

        const targetSpeed = Math.min(2.35, Math.max(0.65, 0.75 + energy * 3.2));
        speedRef.current += (targetSpeed - speedRef.current) * 0.12;

        document.documentElement.style.setProperty(
          "--motion-speed",
          speedRef.current.toFixed(2),
        );
      }

      function animate(now = 0) {
        analyser.getByteFrequencyData(dataArray);

        const shouldUpdateCss = now - lastCssUpdateRef.current > 33;

        if (shouldUpdateCss) {
          lastCssUpdateRef.current = now;

          const nyquist = audioContext.sampleRate / 2;
          const minFrequency = 40;
          const maxFrequency = 15000;
          const smoothedBars = smoothedBarsRef.current;

          let bassTotal = 0;
          let midsTotal = 0;
          let highsTotal = 0;

          for (let i = 0; i < BAR_COUNT; i++) {
            const startFrequency =
              minFrequency *
              Math.pow(maxFrequency / minFrequency, i / BAR_COUNT);

            const endFrequency =
              minFrequency *
              Math.pow(maxFrequency / minFrequency, (i + 1) / BAR_COUNT);

            const startIndex = Math.floor(
              (startFrequency / nyquist) * dataArray.length,
            );

            const endIndex = Math.max(
              startIndex + 1,
              Math.floor((endFrequency / nyquist) * dataArray.length),
            );

            let value = getFrequencyRangeAverage(startIndex, endIndex);
            value = Math.pow(value, 1.45);

            smoothedBars[i] += (value - smoothedBars[i]) * 0.38;

            if (i < 8) bassTotal += smoothedBars[i];
            else if (i < 25) midsTotal += smoothedBars[i];
            else highsTotal += smoothedBars[i];

            document.documentElement.style.setProperty(
              `--bar-${i}`,
              smoothedBars[i].toFixed(3),
            );
          }

          updateBeatAndSpeed(
            bassTotal / 8,
            midsTotal / 17,
            highsTotal / 15,
            now,
          );
        }

        animationFrameRef.current = requestAnimationFrame(animate);
      }

      setAudioReady(true);
      animate();
    } catch (error) {
      setAudioReady(false);
      setStatusMessage(error.message);
    }
  }

  function getAlbumColor(imageUrl) {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = imageUrl;

    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });

        canvas.width = 80;
        canvas.height = 80;

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const buckets = {};

        for (let i = 0; i < data.length; i += 16) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];

          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const saturation = max - min;
          const brightness = r + g + b;

          if (brightness < 55 || brightness > 690) continue;
          if (saturation < 18) continue;

          const isBrownOrTan = r > g && g > b && r - b > 35;
          const isSkinOrGold = r > 120 && g > 80 && b < 90;

          const coolBias = b >= r ? 1.9 : 1;
          const brownPenalty = isBrownOrTan || isSkinOrGold ? 0.18 : 1;

          const key = [
            Math.round(r / 20) * 20,
            Math.round(g / 20) * 20,
            Math.round(b / 20) * 20,
          ].join(",");

          const score = (1 + saturation / 255) * coolBias * brownPenalty;
          buckets[key] = (buckets[key] || 0) + score;
        }

        const dominant = Object.entries(buckets).sort((a, b) => b[1] - a[1])[0];
        if (!dominant) return;

        let [r, g, b] = dominant[0].split(",").map(Number);

        const max = Math.max(r, g, b);
        const boost = max < 120 ? 1.65 : 1.28;

        r = Math.min(255, Math.round(r * boost));
        g = Math.min(255, Math.round(g * boost));
        b = Math.min(255, Math.round(b * boost));

        const primary = `rgb(${r}, ${g}, ${b})`;
        const glow = `rgba(${r}, ${g}, ${b}, 0.52)`;
        const softGlow = `rgba(${r}, ${g}, ${b}, 0.22)`;
        const dark = `rgb(${Math.round(r * 0.22)}, ${Math.round(
          g * 0.22,
        )}, ${Math.round(b * 0.22)})`;
        const light = `rgb(${Math.min(255, Math.round(r * 1.45))}, ${Math.min(
          255,
          Math.round(g * 1.45),
        )}, ${Math.min(255, Math.round(b * 1.45))})`;

        document.documentElement.style.setProperty("--album-color", primary);
        document.documentElement.style.setProperty("--album-glow", glow);
        document.documentElement.style.setProperty(
          "--album-soft-glow",
          softGlow,
        );
        document.documentElement.style.setProperty("--album-dark", dark);
        document.documentElement.style.setProperty("--album-light", light);
      } catch {
        document.documentElement.style.setProperty("--album-color", "#6fb6d8");
        document.documentElement.style.setProperty(
          "--album-glow",
          "rgba(111, 182, 216, 0.52)",
        );
        document.documentElement.style.setProperty(
          "--album-soft-glow",
          "rgba(111, 182, 216, 0.22)",
        );
        document.documentElement.style.setProperty("--album-dark", "#101f28");
        document.documentElement.style.setProperty("--album-light", "#b8ecff");
      }
    };
  }

  function showFullscreenControls() {
    setControlsVisible(true);
    clearTimeout(idleTimerRef.current);

    idleTimerRef.current = setTimeout(() => {
      setControlsVisible(false);
    }, 3000);
  }

  const progress = (
    <section className="progress-section">
      <div className="time-row">
        <span>{formatTime(progressMs)}</span>
        <span>{formatTime(durationMs)}</span>
      </div>

      <input
        className="progress-bar"
        type="range"
        min="0"
        max={durationMs || 0}
        value={Math.min(progressMs, durationMs || 0)}
        disabled={!durationMs}
        onPointerDown={() => setIsSeeking(true)}
        onChange={(event) => setProgressMs(Number(event.target.value))}
        onPointerUp={(event) => handleSeek(event.currentTarget.value)}
      />

      <SectionTimeline
        analysis={audioAnalysis}
        progressMs={progressMs}
        durationMs={durationMs}
        loading={analysisLoading}
        error={analysisError}
      />
    </section>
  );

  const controls = (
    <>
      {progress}

      <section className="controls">
        <button disabled={loading} onClick={() => runControl(previousSpotify)}>
          ⏮
        </button>

        {isPlaying ? (
          <button disabled={loading} onClick={() => runControl(pauseSpotify)}>
            ⏸
          </button>
        ) : (
          <button disabled={loading} onClick={() => runControl(playSpotify)}>
            ▶
          </button>
        )}

        <button disabled={loading} onClick={() => runControl(nextSpotify)}>
          ⏭
        </button>

        <button
          onClick={() => {
            setShowVisualizer((value) => !value);
            setIsFullscreen(false);
          }}
        >
          {showVisualizer ? "💿" : "📊"}
        </button>

        {showVisualizer && (
          <button onClick={() => setIsFullscreen((value) => !value)}>⛶</button>
        )}
      </section>

      <section className="audio-source">
        <select
          value={selectedDeviceId}
          onChange={(event) => setSelectedDeviceId(event.target.value)}
        >
          <option value="">Select audio input</option>

          {audioDevices.map((device) => (
            <option key={device.deviceId} value={device.deviceId}>
              {device.label || "Unknown input"}
            </option>
          ))}
        </select>

        <button onClick={connectVisualizerAudio}>
          {audioReady ? "Audio Connected" : "Connect Audio"}
        </button>
      </section>
    </>
  );

  return (
    <>
      <main className="app">
        <section className="player-card">
          <div className="header">
            <p className="eyebrow">My Heckin Cool Visualizer</p>
            <h1>Spotify Controls</h1>
          </div>

          {!isLoggedIn ? (
            <>
              <button className="login-button" onClick={loginWithSpotify}>
                Log in with Spotify
              </button>

              {statusMessage && (
                <p className="status-message">{statusMessage}</p>
              )}
            </>
          ) : (
            <>
              <section
                className={
                  showVisualizer ? "now-playing has-visualizer" : "now-playing"
                }
              >
                <div className="album-wrap">
                  {albumImage ? (
                    <img src={albumImage} alt={track?.name ?? "Album art"} />
                  ) : (
                    <div className="album-placeholder">♪</div>
                  )}
                </div>

                {showVisualizer && <Visualizer type={visualizerType} />}

                <div className="track-info">
                  <p className={isPlaying ? "status playing" : "status"}>
                    {isPlaying ? "Playing" : "Paused"}
                  </p>

                  <h2>{track?.name ?? "No active track"}</h2>
                  <p className="artist">
                    {artistNames ?? "Open Spotify and start a song"}
                  </p>

                  {deviceName && <p className="device">Device: {deviceName}</p>}
                </div>
              </section>

              {statusMessage && (
                <p className="status-message">{statusMessage}</p>
              )}

              <section className="visualizer-select">
                <label htmlFor="visualizer-type">Visualizer</label>
                <select
                  id="visualizer-type"
                  value={visualizerType}
                  onChange={(event) => setVisualizerType(event.target.value)}
                >
                  <option value="bars">Bars</option>
                  <option value="rings">Rings</option>
                  <option value="swirls">Swirls</option>
                  <option value="snake">Snake</option>
                  <option value="particles">Particles</option>
                </select>
              </section>

              {controls}

              <button className="refresh-button" onClick={refreshPlayback}>
                Refresh
              </button>
            </>
          )}
        </section>
      </main>

      {isFullscreen && showVisualizer && (
        <section
          className="fullscreen-mode"
          onMouseMove={showFullscreenControls}
          onMouseEnter={showFullscreenControls}
          onTouchStart={showFullscreenControls}
        >
          <Visualizer fullscreen type={visualizerType} />

          <div className="fullscreen-track">
            <strong>{track?.name ?? "No active track"}</strong>
            <span>{artistNames}</span>
          </div>

          <div
            className={
              controlsVisible ? "bottom-nav visible" : "bottom-nav hidden"
            }
          >
            {controls}
            <button onClick={() => setIsFullscreen(false)}>Close</button>
          </div>
        </section>
      )}
    </>
  );
}
