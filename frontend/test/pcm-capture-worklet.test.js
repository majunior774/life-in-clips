import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const workletSource = readFileSync(new URL('../public/pcm-capture-worklet.js', import.meta.url), 'utf8');

function createWorklet() {
  let Processor;
  class MockAudioWorkletProcessor {
    constructor() {
      this.port = {
        messages: [],
        onmessage: null,
        postMessage(message) {
          this.messages.push(message);
        },
      };
    }
  }

  runInNewContext(workletSource, {
    AudioWorkletProcessor: MockAudioWorkletProcessor,
    sampleRate: 16000,
    registerProcessor: (_name, processor) => {
      Processor = processor;
    },
  });

  const processor = new Processor();
  return {
    processor,
    setCoachSpeaking(speaking) {
      processor.port.onmessage({ data: { type: 'coach-speaking', speaking } });
    },
    processChunk(value) {
      processor.process([[new Float32Array(800).fill(value)]], [], {});
    },
  };
}

test('suppresses mic audio throughout coach playback and forwards it afterward', () => {
  const worklet = createWorklet();
  worklet.setCoachSpeaking(true);
  worklet.processChunk(0.1);
  worklet.processChunk(0.1);
  worklet.processChunk(0.1);
  assert.equal(worklet.processor.port.messages.length, 0);

  worklet.setCoachSpeaking(false);
  worklet.processChunk(0.1);
  assert.equal(worklet.processor.port.messages.length, 1);
  assert.equal(typeof worklet.processor.port.messages[0].byteLength, 'number');
});
