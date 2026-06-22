'use strict';

const fs   = require('fs');
const path = require('path');

class WavWriter {
  constructor(outputDir, sampleRate) {
    this.outputDir  = outputDir;
    this.sampleRate = sampleRate;
    if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });
  }

  // gain: multiply amplitude before saving. Clipped to [-1, 1].
  save(samples, gain = 1) {
    const boosted  = this._applyGain(samples, gain);
    const filename = `session_${Date.now()}.wav`;
    const filepath = path.join(this.outputDir, filename);
    fs.writeFileSync(filepath, this._encode(boosted));
    return filepath;
  }

  _applyGain(samples, gain) {
    if (gain === 1) return samples;
    const out = new Float32Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      out[i] = Math.max(-1, Math.min(1, samples[i] * gain));
    }
    return out;
  }

  _encode(samples) {
    const numChannels   = 1;
    const bitsPerSample = 16;
    const byteRate      = this.sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign    = numChannels * (bitsPerSample / 8);

    const int16 = new Int16Array(samples.length);
    for (let i = 0; i < samples.length; i++) {
      const s  = Math.max(-1, Math.min(1, samples[i]));
      int16[i] = s < 0 ? s * 32768 : s * 32767;
    }

    const dataSize = int16.byteLength;
    const buffer   = Buffer.alloc(44 + dataSize);

    buffer.write('RIFF', 0, 'ascii');
    buffer.writeUInt32LE(36 + dataSize, 4);
    buffer.write('WAVE', 8, 'ascii');
    buffer.write('fmt ', 12, 'ascii');
    buffer.writeUInt32LE(16, 16);
    buffer.writeUInt16LE(1, 20);
    buffer.writeUInt16LE(numChannels, 22);
    buffer.writeUInt32LE(this.sampleRate, 24);
    buffer.writeUInt32LE(byteRate, 28);
    buffer.writeUInt16LE(blockAlign, 32);
    buffer.writeUInt16LE(bitsPerSample, 34);
    buffer.write('data', 36, 'ascii');
    buffer.writeUInt32LE(dataSize, 40);
    Buffer.from(int16.buffer).copy(buffer, 44);

    return buffer;
  }
}

module.exports = WavWriter;
