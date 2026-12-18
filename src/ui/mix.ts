import type { AudioBusComposer } from 'audiobus-input-composer/component';

// The pinned composer exposes MIDI output publicly, but its audition mix is internal.
// Keep that dependency here so the singer and recorder share one audio clock.
interface Audition {
  resume(): Promise<void>;
  context: AudioContext;
  compressor: DynamicsCompressorNode;
  volume: number;
}
export function audition(composer: AudioBusComposer) {
  const host = composer as unknown as { synth: Audition; output: unknown };
  return { band: host.synth, internal: host.output === host.synth };
}

export async function recordMix(band: Audition, vocal?: GainNode) {
  const { Output, BufferTarget, WavOutputFormat, MediaStreamAudioTrackSource } = await import('mediabunny');
  const tap = band.context.createMediaStreamDestination();
  const [track] = tap.stream.getAudioTracks();
  const target = new BufferTarget();
  const output = new Output({ format: new WavOutputFormat(), target });
  band.compressor.connect(tap);
  vocal?.connect(tap);
  function release() {
    band.compressor.disconnect(tap);
    vocal?.disconnect(tap);
    track.stop();
  }
  try {
    const source = new MediaStreamAudioTrackSource(track, { codec: 'pcm-s16' });
    output.addAudioTrack(source);
    await output.start();
    return {
      error: source.errorPromise,
      async finish(cancel = false) {
        try {
          if (cancel) await output.cancel();
          else await output.finalize();
          return target.buffer;
        } finally { release(); }
      },
    };
  } catch (error) { release(); throw error; }
}
