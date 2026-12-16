import type { Request, Response } from 'express';
import { createServerApp } from '../server.ts';

export default async function handler(req: Request, res: Response) {
  const app = await createServerApp();
  return app(req, res);
}
