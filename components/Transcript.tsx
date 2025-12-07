import { useEffect, useRef } from 'react';

interface TranscriptProps {
  text: string;
  isProcessing: boolean;
}

export function Transcript({ text, isProcessing }: TranscriptProps) {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [text]);

  return (
    <div className="w-full max-w-3xl mx-auto p-6 bg-white/50 backdrop-blur-sm rounded-2xl shadow-sm min-h-[50vh] flex flex-col border border-gray-100 dark:bg-black/20 dark:border-gray-800">
      <div className="flex-1 whitespace-pre-wrap font-sans text-lg leading-relaxed text-gray-800 dark:text-gray-200">
        {text ? (
          <>
            {text}
            {isProcessing && (
              <span className="inline-block w-2 h-4 ml-1 align-middle bg-blue-500 animate-pulse rounded-sm" />
            )}
          </>
        ) : (
          <div className="text-gray-400 italic flex items-center justify-center h-full">
            Start recording to see transcription...
          </div>
        )}
      </div>
      <div ref={endRef} />
    </div>
  );
}
