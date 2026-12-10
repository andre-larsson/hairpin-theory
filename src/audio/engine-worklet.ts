// The engine model (engine-model.ts) in an AudioWorklet, on the browser's audio thread. The page loads this module
// (main.ts hands its address to createSound), and sound.ts makes a node of it for each engine: no inputs, one output
// of two channels, the exhaust (0) and the firing (1). The revs, the charge and the burn come in as parameters, once
// for each block of 128 samples; the node's voice and the model's gains come with it when it is made. A message
// on its port stops it. This file and sound.ts are the ones that touch WebAudio.

import { ENGINE_PROCESSOR, createEngineModel, type EngineModel, type EngineVoice, type Gains } from './engine-model.ts';

// The audio thread's own names, which the DOM's types do not have.
declare const sampleRate: number;
declare function registerProcessor(name: string, processor: unknown): void;
declare class AudioWorkletProcessor { constructor(); readonly port: MessagePort }

/** What sound.ts hands a node when it makes one. */
interface EngineOptions { voice: EngineVoice; gains: Gains }

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors(): { name: string; defaultValue: number; minValue: number; maxValue: number; automationRate: 'k-rate' }[] {
    return [
      { name: 'rpm', defaultValue: 0, minValue: 0, maxValue: 30000, automationRate: 'k-rate' },
      { name: 'charge', defaultValue: 1, minValue: 0, maxValue: 4, automationRate: 'k-rate' },
      { name: 'burn', defaultValue: 0, minValue: 0, maxValue: 1.5, automationRate: 'k-rate' },
    ];
  }
  private model: EngineModel;
  private alive = true;
  constructor(options: { processorOptions?: EngineOptions }) {
    super();
    const o = options.processorOptions;
    if (!o) throw new Error('the engine processor was made without its voice');
    this.model = createEngineModel(o.voice, sampleRate, { gains: o.gains, seed: Math.floor(Math.random() * 4294967296) });
    // 'stop': the node is retired (sound.ts); the processor ends, and closes its port so that nothing holds it
    this.port.onmessage = () => { this.alive = false; this.port.close(); };
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][], parameters: Record<string, Float32Array>): boolean {
    const out = outputs[0], air = out?.[0], body = out?.[1];
    if (!this.alive) return false;
    if (!air || !body) return true;
    this.model.render(air, body, 0, air.length, { rpm: parameters.rpm?.[0] ?? 0, charge: parameters.charge?.[0] ?? 1, burn: parameters.burn?.[0] ?? 0 });
    return true;
  }
}
registerProcessor(ENGINE_PROCESSOR, EngineProcessor);
