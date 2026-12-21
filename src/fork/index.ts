// fork: single entry point for server-side fork behaviour, called from src/server/index.ts
import type { FastifyInstance } from 'fastify';
import { mkdir } from 'fs/promises';
import { fileAccessHook } from './access';
import { manualUploadsDir } from './importDir';

export async function registerFork(server: FastifyInstance) {
  server.addHook('preHandler', fileAccessHook);

  const dir = manualUploadsDir();
  if (dir) await mkdir(dir, { recursive: true });
}
