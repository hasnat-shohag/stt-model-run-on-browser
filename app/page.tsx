'use client';

import { useEffect, useRef, useState } from 'react';
import { useAudioRecorder } from '@/hooks/useAudioRecorder';
import { Transcript } from '@/components/Transcript';
import { AudioPreview } from '@/components/AudioPreview';

type ReadyState = 'booting' | 'needs-download' | 'downloading' | 'loading' | 'ready' | 'error';
type AppState = 'ready' | 'recording' | 'recorded' | 'transcribing' | 'transcribed';

export default function Home() {
  const [readyState, setReadyState] = useState<ReadyState>('booting');
  const [progress, setProgress] = useState<{ file: string; ratio: number } | null>(null);
  const [appState, setAppState] = useState<AppState>('ready');
  const [transcript, setTranscript] = useState('');
  const workerRef = useRef<Worker | null>(null);

  const { 
    isRecording, 
    recordedAudio, 
    duration,
    startRecording, 
    stopRecording,
    clearRecording,
  } = useAudioRecorder();

  // Initialize Worker and SW
  useEffect(() => {
    // Register SW
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(console.error);
    }

    // Init Worker
    console.log('[Main] Creating STT worker...');
    try {
      workerRef.current = new Worker('/stt.worker.js', { type: 'module' });
      console.log('[Main] Worker created successfully');
      
      workerRef.current.onerror = (error) => {
        console.error('[Main] Worker error event:', error);
      };
      
      workerRef.current.onmessageerror = (error) => {
        console.error('[Main] Worker message error:', error);
      };

      workerRef.current.onmessage = (e) => {
          console.log('[Main] Received message:', e.data);
          const { type, data } = e.data;
          if (type === 'status') {
               if (data === 'READY') {
                   setReadyState('ready');
                   setProgress(null);
               } else if (data === 'Downloading Model...') {
                   setReadyState('downloading');
               } else if (data === 'Loading Model...') {
                   setReadyState('loading');
               }
          } else if (type === 'progress') {
               setProgress({ file: data.file, ratio: data.progress });
          } else if (type === 'result') {
               setTranscript(data.text); 
               setAppState('transcribed');
          } else if (type === 'error') {
               console.error('Worker error:', data);
               setReadyState('error');
               setAppState('ready');
          }
      };
      
      // Trigger load
      console.log('[Main] Sending load message to worker...');
      workerRef.current.postMessage({ type: 'load' });
    } catch (err) {
      console.error('[Main] Failed to create worker:', err);
    }

    return () => workerRef.current?.terminate();
  }, []);

  // Update app state based on recording
  useEffect(() => {
    if (isRecording) {
      setAppState('recording');
    } else if (recordedAudio && appState === 'recording') {
      setAppState('recorded');
    }
  }, [isRecording, recordedAudio, appState]);

  const handleStartRecording = () => {
    setTranscript('');
    clearRecording();
    startRecording();
  };

  const handleStopRecording = () => {
    stopRecording();
  };

  const handleTranscribe = () => {
    if (!recordedAudio || !workerRef.current) return;
    
    console.log('[Main] Sending audio to worker for transcription');
    setAppState('transcribing');
    
    workerRef.current.postMessage({ 
      type: 'transcribe', 
      audioData: recordedAudio.audioData,
      duration: recordedAudio.duration,
    }, [recordedAudio.audioData.buffer]);
  };

  const handleRecordAgain = () => {
    setTranscript('');
    clearRecording();
    setAppState('ready');
  };

  const handleDownloadTxt = () => {
    const blob = new Blob([transcript], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'transcript.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <main className="min-h-screen bg-gray-50 text-gray-900 font-sans dark:bg-gray-900 dark:text-gray-100 flex flex-col">
      <header className="p-6 border-b border-gray-200 dark:border-gray-800 flex justify-between items-center bg-white/80 dark:bg-gray-900/80 backdrop-blur-md sticky top-0 z-10">
        <h1 className="text-xl font-semibold tracking-tight">Antigravity STT <span className="text-xs font-normal text-gray-500 uppercase ml-2 border border-gray-200 rounded px-1.5 py-0.5">Local • PWA</span></h1>
        
        <div className="flex gap-3">
            <button 
              onClick={() => navigator.clipboard.writeText(transcript)} 
              className="px-3 py-1.5 text-sm rounded-md bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 transition"
              disabled={!transcript}
            >
              Copy
            </button>
            <button 
              onClick={handleDownloadTxt}
              className="px-3 py-1.5 text-sm rounded-md bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 transition"
              disabled={!transcript}
            >
              Save .txt
            </button>
        </div>
      </header>

      <div className="flex-1 max-w-4xl mx-auto w-full p-4 sm:p-8 flex flex-col gap-6">
        
        {/* Status Area */}
        {readyState !== 'ready' && (
          <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-orange-100 dark:border-orange-900/30 flex flex-col items-center gap-3 text-center animate-in fade-in zoom-in duration-300">
             {readyState === 'booting' && <p>Initializing local engine...</p>}
             {readyState === 'downloading' && (
                <div className="w-full max-w-sm space-y-2">
                    <p className="font-medium">Downloading Model (High-Speed)</p>
                    <p className="text-xs text-gray-500">Only happens once. Stored locally via OPFS.</p>
                    {progress && (
                        <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                           <div className="h-full bg-blue-600 transition-all duration-300" style={{ width: `${Math.round(progress.ratio * 100)}%` }} />
                        </div>
                    )}
                    <p className="text-xs font-mono">{progress?.file}</p>
                </div>
             )}
             {readyState === 'loading' && <p className="animate-pulse">Loading model into memory...</p>}
             {readyState === 'error' && <p className="text-red-500">Failed to load engine.</p>}
          </div>
        )}

        {/* Recording Duration */}
        {isRecording && (
          <div className="bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-red-100 dark:border-red-900/30 flex items-center justify-center gap-3">
            <span className="relative flex h-3 w-3">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500"></span>
            </span>
            <span className="text-lg font-mono font-semibold">{formatDuration(duration)}</span>
          </div>
        )}

        {/* Audio Preview */}
        {recordedAudio && appState === 'recorded' && (
          <AudioPreview audioBlob={recordedAudio.blob} duration={recordedAudio.duration} />
        )}

        {/* Transcription Area */}
        {(appState === 'transcribing' || appState === 'transcribed') && (
          <Transcript text={transcript} isProcessing={appState === 'transcribing'} />
        )}

        {/* Action Buttons */}
        <div className="fixed bottom-8 left-1/2 -translate-x-1/2 z-20 flex gap-3">
          {/* Recording State */}
          {(appState === 'ready' || appState === 'recording') && (
            <button
              onClick={isRecording ? handleStopRecording : handleStartRecording}
              disabled={readyState !== 'ready'}
              className={`
                flex items-center gap-3 px-8 py-4 rounded-full font-medium text-lg shadow-lg
                transition-all hover:scale-105 active:scale-95 disabled:opacity-50 disabled:pointer-events-none
                ${isRecording 
                   ? 'bg-red-500 text-white shadow-red-500/30' 
                   : 'bg-blue-600 text-white shadow-blue-600/30'}
              `}
            >
              {isRecording ? (
                <>
                  <span className="relative flex h-3 w-3">
                     <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span>
                     <span className="relative inline-flex rounded-full h-3 w-3 bg-white"></span>
                  </span>
                  Stop Recording
                </>
              ) : (
                <>🎤 Start Recording</>
              )}
            </button>
          )}

          {/* Recorded State - Show Transcribe Button */}
          {appState === 'recorded' && (
            <>
              <button
                onClick={handleRecordAgain}
                className="flex items-center gap-2 px-6 py-4 rounded-full font-medium text-lg shadow-lg bg-gray-500 text-white shadow-gray-500/30 transition-all hover:scale-105 active:scale-95"
              >
                🔄 Record Again
              </button>
              <button
                onClick={handleTranscribe}
                className="flex items-center gap-2 px-8 py-4 rounded-full font-medium text-lg shadow-lg bg-green-600 text-white shadow-green-600/30 transition-all hover:scale-105 active:scale-95"
              >
                ✨ Transcribe
              </button>
            </>
          )}

          {/* Transcribed State - Show Record Again */}
          {appState === 'transcribed' && (
            <button
              onClick={handleRecordAgain}
              className="flex items-center gap-2 px-8 py-4 rounded-full font-medium text-lg shadow-lg bg-blue-600 text-white shadow-blue-600/30 transition-all hover:scale-105 active:scale-95"
            >
              🎤 Record Again
            </button>
          )}

          {/* Transcribing State - Show Loading */}
          {appState === 'transcribing' && (
            <button
              disabled
              className="flex items-center gap-2 px-8 py-4 rounded-full font-medium text-lg shadow-lg bg-blue-600 text-white shadow-blue-600/30 opacity-75"
            >
              <span className="animate-spin">⏳</span> Transcribing...
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
