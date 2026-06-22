'use strict';

const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const ffmpegPath = require('ffmpeg-static');

// afftdn = FFT-based denoiser built into ffmpeg.
// Suppresses stationary noise (fans, hum, electrical noise).
// nf=-25 = noise floor estimate at -25dB. Tune in config if too aggressive/soft.
const FFMPEG_DENOISE_FILTER = 'afftdn=nf=-25';

class Capture extends EventEmitter {
  constructor(captureRate) {
    super();
    this.captureRate = captureRate;
    this.process = null;
  }

  async listDevices() {
    return new Promise((resolve) => {
      const proc = spawn(ffmpegPath, ['-list_devices', 'true', '-f', 'dshow', '-i', 'dummy']);
      let stderr = '';
      proc.stderr.on('data', d => (stderr += d.toString()));
      proc.on('close', () => {
        const devices = [];
        let inAudioSection = false;
        for (const line of stderr.split('\n')) {
          // ffmpeg 6.x tags each device inline: "Device Name" (audio)
          if (line.includes('(audio)') && !line.includes('Alternative name')) {
            const match = line.match(/"([^"]+)"/);
            if (match) devices.push(match[1]);
          }
        }
        resolve(devices);
      });
    });
  }

  async start(deviceName = 'auto') {
    let device = deviceName;
    if (device === 'auto') {
      const devices = await this.listDevices();
      if (devices.length === 0) {
        this.emit('error', new Error(
          'No audio input devices found via DirectShow.\n' +
          'Ensure a microphone is connected and Windows mic permissions are enabled.'
        ));
        return;
      }
      device = devices[0];
      console.log(`[CAPTURE] Device: "${device}"`);
    }

    const args = [
      '-f', 'dshow',
      '-i', `audio=${device}`,
      '-af', FFMPEG_DENOISE_FILTER,  // denoise before piping out
      '-ar', String(this.captureRate),
      '-ac', '1',       // mono
      '-f', 'f32le',    // raw float32 little-endian PCM
      'pipe:1'
    ];

    this.process = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this.process.stdout.on('data', chunk => this.emit('data', chunk));

    let stderrBuf = '';
    this.process.stderr.on('data', d => (stderrBuf += d.toString()));
    this.process.on('error', err => this.emit('error', err));
    this.process.on('close', (code) => {
      if (code !== 0 && code !== null) {
        const tail = stderrBuf.split('\n').slice(-8).join('\n');
        this.emit('error', new Error(`ffmpeg exited (code ${code}):\n${tail}`));
      }
    });
  }

  stop() {
    if (this.process) {
      this.process.kill('SIGTERM');
      this.process = null;
    }
  }
}

module.exports = Capture;
