'use strict';

const path = require('path');
const config = require('./config.json');

const Capture   = require('./pipeline/capture');
const WavWriter = require('./pipeline/wav-writer');
const { VAD, TARGET_FRAME_SIZE, TARGET_SAMPLE_RATE } = require('./pipeline/vad');

const USE_GUI = process.argv.includes('--gui');

function bufferToFloat32(buf) {
  const samples = new Float32Array(buf.length / 4);
  for (let i = 0; i < samples.length; i++) {
    samples[i] = buf.readFloatLE(i * 4);
  }
  return samples;
}

async function main() {
  console.log('Initializing pipeline...');

  const vad = new VAD(config.sileroThreshold);
  await vad.init(config.captureRate);
  console.log('[OK] Silero VAD ready');

  const wavWriter = new WavWriter(config.outputDir, TARGET_SAMPLE_RATE);

  let broadcast = () => {};
  if (USE_GUI) {
    const guiServer = require('./gui/server');
    broadcast = await guiServer.start(config.guiPort);
    console.log(`[GUI] http://localhost:${config.guiPort}`);
  }

  const sessionChunks = [];
  let frameCount = 0;
  let queue = Promise.resolve();

  async function processChunk(rawChunk) {
    const samples48k = bufferToFloat32(rawChunk);
    const frames = await vad.process(samples48k);

    for (const { isSpeech, samples } of frames) {
      frameCount++;
      const label = isSpeech ? 'SPEECH' : 'SILENCE';
      const color  = isSpeech ? '\x1b[32m' : '\x1b[90m';
      process.stdout.write(`\r${color}[${label}]\x1b[0m  frame ${frameCount}   `);

      broadcast({ type: label });

      sessionChunks.push(isSpeech
        ? new Float32Array(samples)
        : new Float32Array(TARGET_FRAME_SIZE)
      );
    }
  }

  const capture = new Capture(config.captureRate);

  capture.on('data', (rawChunk) => {
    queue = queue.then(() => processChunk(rawChunk)).catch(console.error);
  });

  capture.on('error', (err) => {
    console.error('\n[ERROR]', err.message);
    process.exit(1);
  });

  async function shutdown() {
    process.stdout.write('\n');
    console.log('[STOPPING] saving WAV...');
    capture.stop();
    vad.destroy();

    if (sessionChunks.length === 0) {
      console.log('[WARN] No audio captured.');
      process.exit(0);
    }

    const totalSamples = sessionChunks.reduce((n, c) => n + c.length, 0);
    const merged = new Float32Array(totalSamples);
    let offset = 0;
    for (const chunk of sessionChunks) {
      merged.set(chunk, offset);
      offset += chunk.length;
    }

    const outPath = wavWriter.save(merged, config.outputGain ?? 1);
    console.log(`[SAVED]  ${outPath}`);
    console.log(`[INFO]   ${(totalSamples / TARGET_SAMPLE_RATE).toFixed(2)}s @ ${TARGET_SAMPLE_RATE}Hz`);
    process.exit(0);
  }

  process.on('SIGINT',  shutdown);
  process.on('SIGTERM', shutdown);

  console.log('[READY] listening...');
  await capture.start(config.deviceName);
}

main().catch(err => {
  console.error('[FATAL]', err.message);
  process.exit(1);
});
