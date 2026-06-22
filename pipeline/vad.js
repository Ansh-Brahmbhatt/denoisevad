'use strict';

const { RealTimeVAD } = require('avr-vad');

// avr-vad wrapper around Silero VAD (legacy model).
// - sampleRate: captureRate tells avr-vad to set up its own internal resampler.
// - onFrameProcessed(probs, frame): per-frame callback; probs.isSpeech is 0-1 probability.
// - Must call vad.start() before processAudio().

const TARGET_SAMPLE_RATE = 16000;
const TARGET_FRAME_SIZE  = 1536;

class VAD {
  constructor(positiveSpeechThreshold = 0.5) {
    this.posThreshold = positiveSpeechThreshold;
    this.negThreshold = positiveSpeechThreshold - 0.15;
    this.vad          = null;
    this._frameQueue  = [];
  }

  async init(captureRate) {
    this.vad = await RealTimeVAD.new({
      model:                    'legacy',
      sampleRate:               captureRate,  // avr-vad resamples captureRate → 16kHz internally
      frameSamples:             TARGET_FRAME_SIZE,
      positiveSpeechThreshold:  this.posThreshold,
      negativeSpeechThreshold:  this.negThreshold,
      preSpeechPadFrames:       3,
      redemptionFrames:         16,
      minSpeechFrames:          2,
      onFrameProcessed: (probs, frame) => {
        this._frameQueue.push({
          isSpeech:    probs.isSpeech >= this.posThreshold,
          probability: probs.isSpeech,
          samples:     frame,   // Float32Array at 16kHz, 1536 samples
        });
      },
    });

    this.vad.start(); // sets active = true, required before processAudio()
  }

  // Feed raw captureRate Float32Array samples.
  // Returns array of { isSpeech, probability, samples } — one entry per complete frame.
  // May return 0 entries if not enough samples have accumulated yet.
  async process(inputSamples) {
    this._frameQueue = [];
    await this.vad.processAudio(inputSamples);
    return this._frameQueue.splice(0);
  }

  destroy() {
    if (this.vad) {
      this.vad.destroy();
      this.vad = null;
    }
  }
}

module.exports = { VAD, TARGET_FRAME_SIZE, TARGET_SAMPLE_RATE };
