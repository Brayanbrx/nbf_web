import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';
import { contentSecurityPolicy } from './csp';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.disable('x-powered-by');
const angularApp = new AngularNodeAppEngine();

/** Healthcheck del contenedor: no renderiza Angular ni consulta la API. */
app.get('/healthz', (_req, res) => {
  res.set('Cache-Control', 'no-store').type('text/plain').send('ok');
});

/** Los archivos con hash en el nombre no cambian nunca; los demás (logo, íconos) se renuevan cada día. */
const HASHED = /-[\w-]{8}\.(js|css|woff2)$/;
app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, path) =>
      res.setHeader(
        'Cache-Control',
        HASHED.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      ),
  }),
);

/** Todo lo demás lo renderiza Angular (SSR). */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then(async (response) =>
      response ? writeResponseToNodeResponse(await protect(response), res) : next(),
    )
    .catch(next);
});

/** Añade la política de contenido. En desarrollo no: el servidor de Angular inyecta los suyos. */
async function protect(response: Response): Promise<Response> {
  if (
    process.env['NODE_ENV'] !== 'production' ||
    !response.headers.get('Content-Type')?.startsWith('text/html')
  ) {
    return response;
  }
  const html = await response.text();
  const headers = new Headers(response.headers);
  headers.set('Content-Security-Policy', contentSecurityPolicy(html));
  return new Response(html, { status: response.status, headers });
}

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['PORT'] ?? 4000);
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(JSON.stringify({ level: 'info', msg: 'storefront SSR escuchando', port }));
  });
}

/** Manejador usado por el Angular CLI (dev-server y build). */
export const reqHandler = createNodeRequestHandler(app);
