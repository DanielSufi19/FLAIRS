import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, scrypt, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';

const deriveKey = promisify(scrypt);
const db = new DatabaseSync(process.env.FLAIRS_DB || new URL('./accounts.sqlite', import.meta.url));
db.exec(`
  CREATE TABLE IF NOT EXISTS passenger (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL
  )
`);
const findAccount = db.prepare('SELECT * FROM passenger WHERE email = ?');
const addAccount = db.prepare('INSERT INTO passenger (email, salt, password_hash) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING');
const sessionKey = randomBytes(32);
const fakeSalt = randomBytes(16).toString('hex');
const sessionLifetime = 3600;
const port = Number(process.env.PORT || 3000);

function sign(value) {
  return createHmac('sha256', sessionKey).update(value).digest('hex');
}

function sessionAccount(request) {
  const match = request.headers.cookie?.match(/(?:^|;\s*)flairs_session=(\d+\.\d+)\.([a-f0-9]{64})(?:;|$)/);
  if (!match || !timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(match[1])))) return null;
  const [id, expiry] = match[1].split('.');
  return Date.now() < Number(expiry) ? id : null;
}

function json(response, status, data, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  response.end(JSON.stringify(data));
}

async function readDetails(request) {
  let length = 0;
  const chunks = [];
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 8192) {
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }
  try {
    const data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

async function authenticate(request, response, register) {
  const origin = request.headers.origin;
  if (origin && origin !== 'http://' + request.headers.host) {
    return json(response, 403, { message: 'Open FLAIRS directly to submit this form.' });
  }

  const details = await readDetails(request);
  const email = typeof details?.email === 'string' ? details.email.trim().toLowerCase() : '';
  const password = details?.password;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== 'string' || password.length === 0 || password.length > 128) {
    return json(response, 400, { message: 'Enter a valid email and password.' });
  }

  if (register) {
    if (password.length < 8 || password !== details.confirmation) {
      return json(response, 400, { message: 'Use at least 8 characters and enter the same password twice.' });
    }
    const salt = randomBytes(16).toString('hex');
    const hash = await deriveKey(password, salt, 64);
    const result = addAccount.run(email, salt, hash.toString('hex'));
    return result.changes
      ? json(response, 201, { message: 'Account created.' })
      : json(response, 409, { message: 'This email already has an account. Please log in.' });
  }

  const account = findAccount.get(email);
  const hash = await deriveKey(password, account?.salt ?? fakeSalt, 64);
  if (!account || !timingSafeEqual(hash, Buffer.from(account.password_hash, 'hex'))) {
    return json(response, 401, { message: 'The email or password is incorrect.' });
  }
  const session = account.id + '.' + (Date.now() + sessionLifetime * 1000);
  return json(response, 200, { message: 'You are logged in.' }, {
    'Set-Cookie': 'flairs_session=' + session + '.' + sign(session) +
      '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + sessionLifetime,
  });
}

const files = new Map([
  ['/index.html', 'text/html; charset=utf-8'],
  ['/register.html', 'text/html; charset=utf-8'],
  ['/assets/roboto.ttf', 'font/ttf'],
  ['/styles.css', 'text/css; charset=utf-8'],
  ['/auth.js', 'text/javascript; charset=utf-8'],
]);

createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'POST' && (path === '/api/register' || path === '/api/login')) {
      return await authenticate(request, response, path === '/api/register');
    }
    if (request.method === 'GET' && path === '/api/session') {
      return json(response, 200, { signedIn: Boolean(sessionAccount(request)) });
    }
    const filename = path === '/' ? '/index.html' : path;
    const type = files.get(filename) ??
      (/^\/assets\/(login|register)-img\w+\.svg$/.test(filename) ? 'image/svg+xml' : null);
    if (request.method !== 'GET' || !type) {
      return json(response, 404, { message: 'Page not found.' });
    }
    const content = await readFile(new URL('.' + filename, import.meta.url));
    response.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
    response.end(content);
  } catch (error) {
    if (error.code === 'ENOENT') return json(response, 404, { message: 'File not found.' });
    console.error(error.message);
    return json(response, 500, { message: 'FLAIRS encountered an error. Try again.' });
  }
}).listen(port, '127.0.0.1', () => console.log('FLAIRS is running at http://127.0.0.1:' + port));
