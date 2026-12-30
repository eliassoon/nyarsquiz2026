import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT ?? 8765);
const publicRoot = fileURLToPath(new URL('./public/', import.meta.url));

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
};

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65_535) {
  throw new Error('PORT must be an integer between 1 and 65535.');
}

function sendError(response, status, message) {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
  response.end(message);
}

const server = createServer(async (request, response) => {
  if (!['GET', 'HEAD'].includes(request.method)) {
    response.setHeader('Allow', 'GET, HEAD');
    sendError(response, 405, 'Method not allowed');
    return;
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(request.url, `http://${HOST}:${PORT}`).pathname);
  } catch {
    sendError(response, 400, 'Bad request');
    return;
  }

  if (pathname.includes('\0') || pathname.includes('\\')) {
    sendError(response, 400, 'Bad request');
    return;
  }

  const filePath = resolve(publicRoot, `.${pathname === '/' ? '/index.html' : pathname}`);
  const relativePath = relative(publicRoot, filePath);

  if (relativePath === '..' || relativePath.startsWith(`..${sep}`)) {
    sendError(response, 403, 'Forbidden');
    return;
  }

  const contentType = contentTypes[extname(filePath)];
  if (!contentType) {
    sendError(response, 404, 'Not found');
    return;
  }

  try {
    const data = await readFile(filePath);

    response.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': data.length,
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    response.end(request.method === 'HEAD' ? undefined : data);
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EISDIR'].includes(error.code)) {
      sendError(response, 404, 'Not found');
    } else {
      console.error(error);
      sendError(response, 500, 'Internal server error');
    }
  }
});

server.on('error', error => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Close the other server or choose another PORT.`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log(`Nyårsquiz: http://${HOST}:${PORT}/`);
  console.log('Open the address in your browser. Stop the server with Ctrl+C.');
});
