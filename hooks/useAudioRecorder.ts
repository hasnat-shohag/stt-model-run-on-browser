import { useState, useRef, useCallback } from 'react';

export interface RecordedAudio {
  blob: Blob;           // For preview playback
  audioData: Float32Array;  // For transcription
  duration: number;     // In seconds
}

export function useAudioRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [recordedAudio, setRecordedAudio] = useState<RecordedAudio | null>(null);
  const [duration, setDuration] = useState(0);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const audioChunksRef = useRef<Float32Array[]>([]);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedBlobChunksRef = useRef<Blob[]>([]);
  const startTimeRef = useRef<number>(0);
  const durationIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const startRecording = useCallback(async () => {
    try {
      // Reset previous recording
      audioChunksRef.current = [];
      recordedBlobChunksRef.current = [];
      setRecordedAudio(null);
      setDuration(0);
      
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContext({ sampleRate: 16000 });
      }
      
      // Resume if suspended
      if (audioContextRef.current.state === 'suspended') {
        await audioContextRef.current.resume();
      }

      // Add audio module
      try {
        await audioContextRef.current.audioWorklet.addModule('/audio-processor.js');
      } catch (e) {
        console.warn('Module already added or failed', e);
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      // Create MediaRecorder for blob (preview)
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          recordedBlobChunksRef.current.push(event.data);
        }
      };
      
      mediaRecorder.start();

      // Create AudioWorklet for Float32Array (transcription)
      const source = audioContextRef.current.createMediaStreamSource(stream);
      const workletNode = new AudioWorkletNode(audioContextRef.current, 'audio-processor');
      
      workletNode.port.onmessage = (event) => {
        // Accumulate audio chunks
        audioChunksRef.current.push(event.data);
      };
      
      source.connect(workletNode);
      
      // Connect to muted destination to keep worklet running
      const muteNode = audioContextRef.current.createGain();
      muteNode.gain.value = 0;
      workletNode.connect(muteNode);
      muteNode.connect(audioContextRef.current.destination);

      workletNodeRef.current = workletNode;
      
      // Start duration timer
      startTimeRef.current = Date.now();
      durationIntervalRef.current = setInterval(() => {
        const elapsed = (Date.now() - startTimeRef.current) / 1000;
        setDuration(elapsed);
      }, 100);
      
      setIsRecording(true);
    } catch (err) {
      console.error('Failed to start recording', err);
    }
  }, []);

  const stopRecording = useCallback(() => {
    // Stop duration timer
    if (durationIntervalRef.current) {
      clearInterval(durationIntervalRef.current);
      durationIntervalRef.current = null;
    }
    
    const finalDuration = (Date.now() - startTimeRef.current) / 1000;
    
    // Stop MediaRecorder
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      
      // Wait for final data and create blob
      mediaRecorderRef.current.onstop = () => {
        const blob = new Blob(recordedBlobChunksRef.current, { type: 'audio/webm' });
        
        // Combine all Float32Array chunks
        const totalLength = audioChunksRef.current.reduce((acc, chunk) => acc + chunk.length, 0);
        const combinedAudio = new Float32Array(totalLength);
        let offset = 0;
        for (const chunk of audioChunksRef.current) {
          combinedAudio.set(chunk, offset);
          offset += chunk.length;
        }
        
        setRecordedAudio({
          blob,
          audioData: combinedAudio,
          duration: finalDuration,
        });
      };
    }
    
    // Stop stream
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    
    // Disconnect worklet
    if (workletNodeRef.current) {
      workletNodeRef.current.disconnect();
      workletNodeRef.current = null;
    }
    
    // Suspend audio context
    if (audioContextRef.current) {
      audioContextRef.current.suspend();
    }
    
    setIsRecording(false);
  }, []);

  const clearRecording = useCallback(() => {
    setRecordedAudio(null);
    setDuration(0);
    audioChunksRef.current = [];
    recordedBlobChunksRef.current = [];
  }, []);

  return { 
    isRecording, 
    recordedAudio, 
    duration,
    startRecording, 
    stopRecording,
    clearRecording,
  };
}
