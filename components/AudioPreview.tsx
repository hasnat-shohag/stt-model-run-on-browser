'use client';

import { useEffect, useRef } from 'react';

interface AudioPreviewProps {
  audioBlob: Blob;
  duration: number;
}

export function AudioPreview({ audioBlob, duration }: AudioPreviewProps) {
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (audioRef.current && audioBlob) {
      const url = URL.createObjectURL(audioBlob);
      audioRef.current.src = url;
      
      return () => {
        URL.revokeObjectURL(url);
      };
    }
  }, [audioBlob]);

  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className="w-full max-w-md mx-auto p-4 bg-gray-50 rounded-lg border border-gray-200">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-gray-700">Recorded Audio</span>
        <span className="text-sm text-gray-500">{formatDuration(duration)}</span>
      </div>
      <audio
        ref={audioRef}
        controls
        className="w-full"
        preload="metadata"
      />
    </div>
  );
}
