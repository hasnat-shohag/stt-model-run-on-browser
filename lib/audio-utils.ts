export function resampleAudio(audioBuffer: Float32Array, targetSampleRate: number, sourceSampleRate: number): Float32Array {
  if (sourceSampleRate === targetSampleRate) {
    return audioBuffer;
  }
  
  const ratio = sourceSampleRate / targetSampleRate;
  const newLength = Math.round(audioBuffer.length / ratio);
  const result = new Float32Array(newLength);
  
  for (let i = 0; i < newLength; i++) {
    const srcIndex = i * ratio;
    const srcIndexFloor = Math.floor(srcIndex);
    const srcIndexCeil = Math.min(srcIndexFloor + 1, audioBuffer.length - 1);
    const weight = srcIndex - srcIndexFloor;
    
    result[i] = audioBuffer[srcIndexFloor] * (1 - weight) + audioBuffer[srcIndexCeil] * weight;
  }
  
  return result;
}

export function convertFloat32To16BitPCM(float32Array: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  
  for (let i = 0; i < float32Array.length; i++) {
    let s = Math.max(-1, Math.min(1, float32Array[i]));
    s = s < 0 ? s * 0x8000 : s * 0x7FFF;
    view.setInt16(i * 2, s, true);
  }
  
  return buffer;
}
