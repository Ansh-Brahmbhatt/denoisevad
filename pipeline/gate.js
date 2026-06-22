'use strict';

// Amplitude gate for primary speaker isolation.
// "Closest mic = loudest" — gates out distant background voices.
// Calibrates noise floor silently for first calibrationMs milliseconds.

class Gate {
  constructor(amplitudeMultiplier, calibrationMs, sampleRate) {
    this.multiplier = amplitudeMultiplier;
    this.calibrationSamplesNeeded = Math.floor((calibrationMs / 1000) * sampleRate);
    this.samplesAccumulated = 0;
    this.calibrating = true;
    this.noiseFloor  = 0;
    this._rmsSum     = 0;
    this._frameCount = 0;
  }

  _rms(frame) {
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    return Math.sqrt(sum / frame.length);
  }

  // Call on every frame during calibration period.
  update(frame) {
    if (!this.calibrating) return;
    this._rmsSum += this._rms(frame);
    this._frameCount++;
    this.samplesAccumulated += frame.length;
    if (this.samplesAccumulated >= this.calibrationSamplesNeeded) {
      this.noiseFloor = this._rmsSum / this._frameCount;
      this.calibrating = false;
      console.log(
        `[GATE] Noise floor: ${this.noiseFloor.toExponential(3)}` +
        ` | Threshold (x${this.multiplier}): ${(this.noiseFloor * this.multiplier).toExponential(3)}`
      );
    }
  }

  isCalibrating() { return this.calibrating; }

  // true = primary speaker likely active (frame is loud enough)
  check(frame) {
    return this._rms(frame) >= this.noiseFloor * this.multiplier;
  }
}

module.exports = Gate;
