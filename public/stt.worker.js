// Production STT Worker using ES modules
// This uses dynamic import() instead of importScripts()

console.log('[STT Worker] Initializing...');

let transformers = null;
let transcriber = null;
let isModelLoading = false;
let isProcessing = false;

// Load transformers.js dynamically
async function loadTransformers() {
  if (transformers) return transformers;
  
  console.log('[STT Worker] Loading transformers.js from CDN...');
  
  try {
    // Import from CDN using dynamic import
    transformers = await import('https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js');
    console.log('[STT Worker] Transformers.js loaded successfully');
    return transformers;
  } catch (err) {
    console.error('[STT Worker] Failed to load transformers.js:', err);
    throw err;
  }
}

self.onmessage = async (e) => {
  console.log('[STT Worker] Received message:', e.data.type);
  const { type, data } = e.data;

  try {
    if (type === 'load') {
      if (isModelLoading || transcriber) {
        console.log('[STT Worker] Model already loading or loaded');
        return;
      }
      
      isModelLoading = true;
      
      try {
        self.postMessage({ type: 'status', data: 'Loading Library...' });
        
        // Load transformers.js
        const tf = await loadTransformers();
        const { pipeline, env } = tf;
        
        // Configure environment
        env.allowLocalModels = false;
        env.allowRemoteModels = true;
        env.useBrowserCache = true;
        
        self.postMessage({ type: 'status', data: 'Downloading Model...' });
        console.log('[STT Worker] Starting model download...');
        
        // Load Whisper Tiny model with progress tracking
        transcriber = await pipeline(
          'automatic-speech-recognition',
          'Xenova/whisper-base.en',
          {
            progress_callback: (progress) => {
              if (progress.status === 'progress') {
                const percent = progress.progress || 0;
                console.log('[STT Worker] Download progress:', Math.round(percent), '%');
                self.postMessage({ 
                  type: 'progress', 
                  data: { 
                    file: progress.file || 'model',
                    progress: percent / 100
                  } 
                });
              } else if (progress.status === 'done') {
                console.log('[STT Worker] Downloaded:', progress.file);
              }
            }
          }
        );
        
        self.postMessage({ type: 'status', data: 'READY' });
        console.log('[STT Worker] Model loaded and ready!');
      } catch (err) {
        console.error('[STT Worker] Load error:', err);
        self.postMessage({ type: 'error', data: err.message || 'Failed to load model' });
      }
      
      
      isModelLoading = false;
    }

    if (type === 'transcribe') {
      if (!transcriber) {
        console.log('[STT Worker] Transcriber not ready yet');
        return;
      }
      
      if (isProcessing) {
        console.log('[STT Worker] Already processing, please wait');
        return;
      }
      
      try {
        isProcessing = true;
        
        const { audioData, duration } = e.data;
        console.log('[STT Worker] Transcribing audio:', duration.toFixed(2), 's, Samples:', audioData.length);
        
        // Check audio quality (avoid spread operator for large arrays)
        let maxAmplitude = 0;
        let sumAmplitude = 0;
        for (let i = 0; i < audioData.length; i++) {
          const absVal = Math.abs(audioData[i]);
          if (absVal > maxAmplitude) maxAmplitude = absVal;
          sumAmplitude += absVal;
        }
        const avgAmplitude = sumAmplitude / audioData.length;
        console.log('[STT Worker] Audio stats - Max amplitude:', maxAmplitude.toFixed(4), 'Avg amplitude:', avgAmplitude.toFixed(4));
        
        // Normalize audio if it's too quiet (boost the signal)
        let processedAudio = audioData;
        if (maxAmplitude > 0 && maxAmplitude < 0.1) {
          console.log('[STT Worker] Audio is quiet, normalizing...');
          const normalizationFactor = 0.8 / maxAmplitude; // Normalize to 80% of max
          processedAudio = audioData.map(sample => sample * normalizationFactor);
          console.log('[STT Worker] Normalized by factor:', normalizationFactor.toFixed(2));
        }
        
        // Run Whisper inference on complete audio
        const result = await transcriber(processedAudio, {
          language: 'english',
          task: 'transcribe',
          chunk_length_s: 30,
          stride_length_s: 5,
          return_timestamps: false,
          forced_decoder_ids: null,
        });
        
        console.log('[STT Worker] Transcription result:', JSON.stringify(result));
        console.log('[STT Worker] Result text:', result.text);
        
        // Send result
        self.postMessage({ 
          type: 'result', 
          data: { 
            text: result.text || '[No speech detected]',
            chunks: result.chunks || []
          } 
        });
        
        isProcessing = false;
      } catch (err) {
        console.error('[STT Worker] Transcription error:', err);
        self.postMessage({ type: 'error', data: err.message || 'Transcription failed' });
        isProcessing = false;
      }
    }
  } catch (err) {
    console.error('[STT Worker] Message handler error:', err);
    self.postMessage({ type: 'error', data: err.message || 'Unknown error' });
  }
};

console.log('[STT Worker] Worker initialized');
