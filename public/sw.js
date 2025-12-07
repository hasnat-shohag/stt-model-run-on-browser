const CACHE_NAME = 'stt-pwa-v1';

// Mapping for fallback (optional, if we wanted to support lazy loading without worker pre-load)
const CDN_BASE = 'https://huggingface.co/Xenova/whisper-tiny.en/resolve/main/';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Intercept Model Requests
  if (url.pathname.includes('/models/')) {
    event.respondWith(handleModelRequest(event.request));
    return;
  }

  // Standard PWA Caching
  // Cache Next.js chunks and static files
  if (url.pathname.startsWith('/_next/static') || url.pathname.includes('audio-processor.js')) {
     event.respondWith(
       caches.match(event.request).then((response) => {
         return response || fetch(event.request).then((res) => {
           return caches.open(CACHE_NAME).then((cache) => {
             cache.put(event.request, res.clone());
             return res;
           });
         });
       })
     );
     return;
  }

  // Default: Network with optional fallback to cache? 
  // For this demo, we keep it simple: Network Only for pages (Next.js handles SSR/ISR), 
  // or Stale-While-Revalidate if we want true offline navigation.
  // We'll leave it as default browser behavior for now except for models and static assets.
});

async function handleModelRequest(request) {
  const url = new URL(request.url);
  // Extract filename: /models/whisper-tiny.en/config.json -> config.json
  // We assume the structure /models/[model_name]/[filename]
  const parts = url.pathname.split('/');
  const filename = parts[parts.length - 1];
  
  // 1. Try OPFS
  try {
    const root = await navigator.storage.getDirectory();
    const handle = await root.getFileHandle(filename);
    const file = await handle.getFile();
    return new Response(file, {
        headers: {
            'Content-Type': 'application/octet-stream',
            'Cross-Origin-Embedder-Policy': 'require-corp',
            'Cross-Origin-Opener-Policy': 'same-origin'
        }
    });
  } catch (e) {
    // Not in OPFS
  }
  
  // 2. Try IDB
  try {
    const blob = await readFromIDB(filename);
    if (blob) {
         return new Response(blob, {
            headers: {
                'Content-Type': 'application/octet-stream',
                'Cross-Origin-Embedder-Policy': 'require-corp',
                'Cross-Origin-Opener-Policy': 'same-origin'
            }
        });
    }
  } catch (e) {
    // Not in IDB
  }

  // 3. Fallback to Network (if worker didn't pre-load, or it's a new file)
  // We must proxy to actual CDN
  // Note: transformers.js requests might happen before worker pre-load finishes if logic is wrong, 
  // but we designed worker to wait.
  // If we reach here, it's likely a 404 locally.
  console.warn(`Model file ${filename} not found in storage.`);
  return new Response('Not found', { status: 404 });
}

function readFromIDB(key) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('stt-models-db', 1);
    req.onsuccess = (e) => {
      const db = e.target.result;
      // Handle case where store doesn't exist yet
      if (!db.objectStoreNames.contains('models')) {
         resolve(null);
         return;
      }
      const tx = db.transaction('models', 'readonly');
      const store = tx.objectStore('models');
      const getReq = store.get(key);
      getReq.onsuccess = () => {
         if (getReq.result) {
             resolve(new Blob([getReq.result]));
         } else {
             resolve(null);
         }
      };
      getReq.onerror = () => resolve(null);
    };
    req.onerror = () => reject(req.error);
    req.onupgradeneeded = (e) => {
         e.target.result.createObjectStore('models');
    };
  });
}
