console.log('[Test Worker] Loaded!');
self.postMessage({ type: 'test', data: 'Worker is working!' });
