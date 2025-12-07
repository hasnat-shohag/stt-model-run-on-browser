class AudioProcessor extends AudioWorkletProcessor {
  bufferSize = 4096;
  _bytesWritten = 0;
  _buffer = new Float32Array(this.bufferSize);

  constructor() {
    super();
    this.port.onmessage = this.onmessage.bind(this);
  }

  onmessage(event) {
    // Handle messages if needed
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    if (input && input.length > 0) {
      const channelData = input[0];
      
      // We need to buffer this data and send it.
      // Ideally, specific downsampling logic could happen here, 
      // but often it's easier to just send the raw chunks 
      // and let the worker or main thread handle resampling if context.sampleRate is known.
      // However, for performance, simple decimation or averaging can be done here if rates are multiples.
      
      // For now, we just pass the data through to the main thread/worker
      // The main thread will handle the complexities of resampling to 16000Hz using an OfflineAudioContext or similar
      // OR we can just expect the context to be initialized at 16000Hz if the browser supports it.
      
      // Requirement: "Resampling to 16kHz mono"
      // If we can't force the context to 16k, we should do it here or in the worker.
      // Sending raw float32 is fine for now; the Worker will likely use an algorithm.
      
      // optimization: copy to buffer and send larger chunks to reduce message overhead
      this.port.postMessage(channelData);
    }
    return true;
  }
}

registerProcessor('audio-processor', AudioProcessor);
