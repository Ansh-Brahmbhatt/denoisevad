# vad-recorder

Node.js VAD + denoising pipeline. Mic is owned entirely by Node.
The browser (if used) is a read-only status display — no mic access there.

## Pipeline

ffmpeg (Windows dshow, 48kHz mono)
  → RNNoise denoiser        (480-sample / 10ms frames)
  → Downsample 48kHz→16kHz  (3:1 averaging)
  → Amplitude gate          (calibrated noise floor × multiplier)
  → Silero VAD              (512-sample / 32ms frames)
       SPEECH  → keep frame (denoised audio)
       SILENCE → zero frame
  → session buffer → Ctrl+C → WAV saved in ./recordings/

## Setup

  npm install
  npm run download-model

## Run

  node index.js            # terminal only, Ctrl+C to stop and save
  node index.js --gui      # + status display at http://localhost:3000

## Tune (edit config.json, no code changes needed)

  amplitudeMultiplier   4      Gate strictness. Raise to reject more background voices.
  calibrationMs         1500   ms of silence at start to measure noise floor.
  sileroThreshold       0.5    Silero speech probability cutoff [0–1].
  deviceName            "auto" Set to exact dshow name to skip auto-detection.

## Output

  ./recordings/session_<timestamp>.wav
  16kHz mono 16-bit PCM. Speech frames = denoised audio. Silence frames = zeros.
