import { networkInterfaces } from 'node:os';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { devRoom } from './dev-room.ts';

/** Phones cannot open "localhost", so in development the QR code uses this machine's address on the network. */
const lanHost = process.env.LAN_HOST ?? Object.values(networkInterfaces()).flat().find((n) => n && n.family === 'IPv4' && !n.internal)?.address ?? '';

export default defineConfig(({ command }) => ({
  define: { __LAN_HOST__: JSON.stringify(command === 'serve' ? lanHost : '') },
  plugins: [react(), devRoom()],
  build: { rollupOptions: { input: { main: 'index.html', adapter: 'not-the-adapter.html', join: 'join.html' } } },
}));
