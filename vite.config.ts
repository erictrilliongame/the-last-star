import {defineConfig} from 'vite';

const local = {
  host: 'localhost',
  port: 3000,
  cors: false,
  headers: {
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': [
      "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:", "worker-src 'self' blob:", "object-src 'none'",
      "connect-src 'self' ws://localhost:* ws://127.0.0.1:*",
      "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'"
    ].join('; ')
  }
};
export default defineConfig({
  base: './',
  server: { ...local, fs: {strict: true, deny: ['.env', '.env.*', '*.{crt,pem,key}', '**/.git/**']} },
  preview: local,
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800, // The WebGPU module loads only when entering the galaxy.
    rolldownOptions: {
      output: {codeSplitting: {groups: [
        {name: 'three-core', test: /three\.core\.js/},
        {name: 'three-webgpu', test: /three\.webgpu\.js/},
        {name: 'three-nodes', test: /three\.tsl\.js/}
      ]}}
    }
  }
});
