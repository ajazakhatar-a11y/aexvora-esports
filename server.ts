import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { mountPaymentRoutes } from './server/paymentWebhookServer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  mountPaymentRoutes(app);

  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // Vite 8 serves /@vite/client with an unconditional transport.connect() call even when
    // hmr: false and ws: false. Skip that handshake in dev so the browser never logs
    // "WebSocket closed without opened." while preserving all style/client exports.
    app.use('/@vite/client', (req, res, next) => {
      if (req.method !== 'GET') {
        next();
        return;
      }
      const chunks: Buffer[] = [];
      const origWrite = res.write.bind(res);
      const origEnd = res.end.bind(res);
      res.write = ((chunk: unknown, ...args: unknown[]) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), args[0] as BufferEncoding | undefined));
        }
        return true;
      }) as typeof res.write;
      res.end = ((chunk?: unknown, ...args: unknown[]) => {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk), args[0] as BufferEncoding | undefined));
        }
        res.write = origWrite;
        res.end = origEnd;
        const body = Buffer.concat(chunks)
          .toString('utf8')
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled in this environment */'
          )
          .replace(
            'setupForwardConsoleHandler(transport, forwardConsole);',
            '/* forwardConsole disabled with HMR */'
          );
        res.setHeader('Content-Length', Buffer.byteLength(body));
        return origEnd(body);
      }) as typeof res.end;
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.use((req, res, next) => {
        if (req.path.startsWith('/api')) {
          next();
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CLUTCHZONE server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CLUTCHZONE server:', err);
  process.exit(1);
});
