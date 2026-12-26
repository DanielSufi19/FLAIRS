import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { readFile } from 'node:fs/promises';
import { randomBytes, scrypt, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { activities, budgets, destinationTypes } from '../src/travel-preferences/options.mjs';

import { createRecommendations } from './ai-recommendations.mjs';

import { createCustomerHandler } from './customer.mjs';
import { createOperations } from './operations.mjs';

const deriveKey = promisify(scrypt);
const db = new DatabaseSync(process.env.FLAIRS_DB || new URL('./accounts.sqlite', import.meta.url));
db.exec(`
  CREATE TABLE IF NOT EXISTS passenger (
    id INTEGER PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    salt TEXT NOT NULL,
    password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS passenger_travel_preferences (
    passenger_id INTEGER PRIMARY KEY REFERENCES passenger(id) ON DELETE CASCADE,
    answers_json TEXT,
    completed_at TEXT
  );

  CREATE TRIGGER IF NOT EXISTS begin_passenger_travel_survey
  AFTER INSERT ON passenger
  BEGIN
    INSERT INTO passenger_travel_preferences (passenger_id) VALUES (NEW.id);
  END;
`);
const travelSurvey = db.prepare('SELECT completed_at, answers_json FROM passenger_travel_preferences WHERE passenger_id = ?');
const completeSurvey = db.prepare(`
  UPDATE passenger_travel_preferences
  SET answers_json = ?, completed_at = COALESCE(completed_at, CURRENT_TIMESTAMP)
  WHERE passenger_id = ?
`);

function needsTravelSurvey(passengerId) {
  return travelSurvey.get(passengerId)?.completed_at === null;
}

const findSessionAccount = db.prepare('SELECT password_hash FROM passenger WHERE id = ?');
const findAccount = db.prepare('SELECT * FROM passenger WHERE email = ?');
const addAccount = db.prepare('INSERT INTO passenger (email, salt, password_hash) VALUES (?, ?, ?) ON CONFLICT(email) DO NOTHING');
const sessionKey = randomBytes(32);
const fakeSalt = randomBytes(16).toString('hex');
const sessionLifetime = 3600;
const port = Number(process.env.PORT || 3000);
const lan = process.argv.includes('--lan');

const hostedOrigins = new Set(
  [process.env.RENDER_EXTERNAL_URL, ...((process.env.APP_ORIGIN || '').split(','))]
    .map(value => value?.trim()).filter(Boolean).map(value => {
      const parsed = new URL(value);
      if (parsed.protocol !== 'https:' || parsed.username || parsed.password ||
          parsed.pathname !== '/' || parsed.search || parsed.hash) {
        throw new Error('Use an HTTPS origin without a path for APP_ORIGIN.');
      }
      return parsed.origin;
    })
);
const secureCookie = hostedOrigins.size ? '; Secure' : '';


function sign(value, passwordHash) {
  return createHmac('sha256', sessionKey).update(value).update('.').update(passwordHash).digest('hex');
}

function sessionAccount(request) {
  const match = request.headers.cookie?.match(/(?:^|;\s*)flairs_session=(\d+\.\d+)\.([a-f0-9]{64})(?:;|$)/);
  if (!match) return null;
  const [id, expiry] = match[1].split('.');
  if (Date.now() >= Number(expiry)) return null;
  const passenger = findSessionAccount.get(id);
  return passenger && timingSafeEqual(Buffer.from(match[2]), Buffer.from(sign(match[1], passenger.password_hash))) ? id : null;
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

function isSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  if (hostedOrigins.size) return hostedOrigins.has(origin);
  return origin === 'http://' + request.headers.host;
}

async function authenticate(request, response, register) {
  if (!isSameOrigin(request)) {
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
    'Set-Cookie': 'flairs_session=' + session + '.' + sign(session, account.password_hash) +
      '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + sessionLifetime + secureCookie,
  });
}

function validChoices(values, options, minimum = 0) {
  return Array.isArray(values) && values.length >= minimum && values.length <= Object.keys(options).length &&
    new Set(values).size === values.length && values.every(value => typeof value === 'string' && Object.hasOwn(options, value));
}

async function saveTravelPreferences(request, response) {
  if (!isSameOrigin(request)) return json(response, 403, { message: 'Open FLAIRS directly to save your preferences.' });
  const id = sessionAccount(request);
  if (!id) return json(response, 401, { message: 'Log in to save your preferences.' });

  const { destinations, interests, budget, useSearchHistory = true, useBookingHistory = true } = await readDetails(request) ?? {};
  if (!validChoices(destinations, destinationTypes, 1) ||
      (destinations.includes('anything') && destinations.length > 1) ||
      !validChoices(interests, activities) || typeof useSearchHistory !== 'boolean' ||
      typeof useBookingHistory !== 'boolean' || typeof budget !== 'string' || !Object.hasOwn(budgets, budget)) {
    return json(response, 400, { message: 'Choose valid travel preferences and try again.' });
  }

  completeSurvey.run(JSON.stringify({ destinations, interests, budget, useSearchHistory, useBookingHistory }), id);
  return json(response, 200, { saved: true });
}

function redirect(response, location) {
  response.writeHead(302, { Location: location, 'Cache-Control': 'no-store' });
  response.end();
}

const operations = createOperations(db, { sessionAccount, isSameOrigin, readDetails, json, deriveKey, secureCookie });
const addDemoOperator = db.prepare(`
  INSERT INTO operator_account (id, role, salt, password_hash)
  VALUES (?, ?, ?, ?)
  ON CONFLICT(id) DO NOTHING
`);
const findDemoOperator = db.prepare('SELECT id FROM operator_account WHERE id = ?');

for (const [id, role, password] of [
  ['staff123@gmail.com', 'staff', process.env.DEMO_STAFF_PASSWORD],
  ['manager123@gmail.com', 'manager', process.env.DEMO_MANAGER_PASSWORD],
]) {
  if (!password || findDemoOperator.get(id)) continue;
  if (password.length > 128) throw new Error('Demo operator passwords must have at most 128 characters.');
  const salt = randomBytes(16).toString('hex');
  const hash = await deriveKey(password, salt, 64);
  addDemoOperator.run(id, role, salt, hash.toString('hex'));
}

const customer = createCustomerHandler(db, { sessionAccount, isSameOrigin, readDetails, json, deriveKey, operations });
const recommendations = createRecommendations(db, operations);

const files = new Map([
  ['/operator-login.html', 'text/html; charset=utf-8'],
  ['/operator-login.js', 'text/javascript; charset=utf-8'],
  ['/operator-login.css', 'text/css; charset=utf-8'],
  ['/index.html', 'text/html; charset=utf-8'],
  ['/register.html', 'text/html; charset=utf-8'],
  ['/assets/roboto.ttf', 'font/ttf'],
  ['/styles.css', 'text/css; charset=utf-8'],
  ['/auth.js', 'text/javascript; charset=utf-8'],
]);

createServer(async (request, response) => {
  try {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'GET' && path === '/healthz') {
      return json(response, 200, { ok: true });
    }

    if (request.method === 'POST' && (path === '/api/register' || path === '/api/login')) {
      return await authenticate(request, response, path === '/api/register');
    }
    if (request.method === 'GET' && path === '/api/session') {
      return json(response, 200, { signedIn: Boolean(sessionAccount(request)) });
    }
    if (request.method === 'GET' && path === '/api/travel-preferences') {
      const id = sessionAccount(request);
      if (!id) return json(response, 401, { message: 'Log in to view your preferences.' });
      return json(response, 200, JSON.parse(travelSurvey.get(id)?.answers_json || '{}'));
    }
    if (request.method === 'POST' && path === '/api/travel-preferences') {
      return await saveTravelPreferences(request, response);
    }
    if (request.method === 'GET' && path === '/api/recommendations') {
      const id = sessionAccount(request);
      if (!id) return json(response, 401, { message: 'Log in to view recommendations.' });
      const day = new URL(request.url, 'http://localhost').searchParams.get('day');
      return json(response, 200, await recommendations.get(id, day));
    }
    if (path === '/api/customer' || path.startsWith('/api/customer/')) {
      return await customer(request, response, path);
    }
    if (path === '/api/flights/search' || path === '/api/operator' || path.startsWith('/api/operator/'))
      return await operations.handler(request, response, path, recommendations.logSearch);
    const operatorPage = /^\/operator\/(staff|manager)(?:\/[a-zA-Z0-9% -]+)*\/?$/.exec(path);
    if (request.method === 'GET' && operatorPage) {
      const operator = operations.operatorSession(request);
      if (!operator) return redirect(response, '/operator-login.html');
      if (operator.role !== operatorPage[1]) return redirect(response, '/operator/' + operator.role);
      const page = await readFile(new URL('../dist/index.html', import.meta.url));
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return response.end(page);
    }
    const customerPage = /^\/customer(?:\/[a-zA-Z0-9-]+)*\/?$/.test(path);
    const surveyPage = path === '/travel-preferences' || path === '/travel-preferences/';
    const homePage = /^\/home(?:\/filters(?:\/[a-z-]+)?)?\/?$/.test(path);
    if (request.method === 'GET' && (homePage || surveyPage || customerPage)) {
      const id = sessionAccount(request);
      const groupInvite = /^\/customer\/groups\/([a-f0-9]{32})\/?$/.exec(path)?.[1];
      if (!id) return redirect(response, groupInvite ? '/?shortlist=' + groupInvite : '/');
      const pending = needsTravelSurvey(id);
      if ((homePage || customerPage) && pending)
        return redirect(response, '/travel-preferences' + (groupInvite ? '?shortlist=' + groupInvite : ''));
      if (surveyPage && !pending) return redirect(response, '/home');
      let page;
      try {
        page = await readFile(new URL('../dist/index.html', import.meta.url));
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        return json(response, 503, { message: 'Build the home screen with npm run build, then reload.' });
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return response.end(page);
    }

    const asset = /^\/flight-search-assets\/assets\/([a-z0-9_-]+\.(js|css|svg|png|jpg|ttf))$/i.exec(path);
    if (request.method === 'GET' && asset) {
      const types = { js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', ttf: 'font/ttf' };
      const content = await readFile(new URL('../dist/assets/' + asset[1], import.meta.url));
      response.writeHead(200, {
        'Content-Type': types[asset[2].toLowerCase()],
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=31536000, immutable',
      });
      return response.end(content);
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
}).listen(port, lan ? '0.0.0.0' : '127.0.0.1', () => {
  console.log('FLAIRS is running at http://127.0.0.1:' + port);
  if (lan) {
    for (const [name, addresses] of Object.entries(networkInterfaces())) {
      for (const entry of addresses) {
        if (entry.family === 'IPv4' && !entry.internal) {
          console.log(name + ': http://' + entry.address + ':' + port);
        }
      }
    }
  }
});
