/**
 * ╔══════════════════════════════════════════════════════════════════════════════╗
 * ║  CRYPTOCURRENCY PORTFOLIO TRACKER API                                        ║
 * ║  Kelompok 7 — Rekayasa API (F09252013) | Universitas Tadulako                ║
 * ║  Project Based 2 — Standard Industry Edition + Web Dashboard                 ║
 * ║                                                                              ║
 * ║  Anggota Kelompok 7:                                                         ║
 * ║  1. Linolian (F5512520060)                                                   ║
 * ║  2. Abdul Aziz (F5512520065)                                                 ║
 * ║  3. Abdullah Hanif (F5512520055)                                             ║
 * ║  4. Ryan Prasetya (F5512520053)                                              ║
 * ║  5. Yusuf Satrio Yudho (F5512520070)                                         ║
 * ║                                                                              ║
 * ║  Technology: Node.js HTTP Module (No Framework) + GraphQL                    ║
 * ║  Integration: CoinGecko API (Live + OHLC) & Open-Meteo API                   ║
 * ║  Storage: JSON Files with fs Module                                          ║
 * ╚══════════════════════════════════════════════════════════════════════════════╝
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const resolvers = require('./graphql-resolvers');
const {
  PortfolioType,
  HoldingType,
  TransactionType,
  CurrentPriceType,
  PortfolioValueType,
  HoldingPerformanceType,
  PortfolioPerformanceType,
} = require('./graphql-schema');

// ==================== ENV LOADER (NO EXTERNAL PACKAGE) ====================
function loadEnv() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    const val = line.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, '');
    if (key && !(key in process.env)) {
      process.env[key] = val;
    }
  }
}
loadEnv();

// ==================== SECURITY CONFIGURATION ====================
const API_KEY = process.env.API_KEY || 'crypto-portfolio-api-key-2026';
const JWT_SECRET = process.env.JWT_SECRET || 'kelompok7-crypto-portfolio-jwt-secret-key-pb2-2026';
const TOKEN_EXPIRY = Number(process.env.TOKEN_EXPIRY) || 86400; // 24 hours

// Password hashing with scrypt + salt (Praktikum 5 standard)
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const expectedBuf = Buffer.from(keyHex, 'hex');
  const actualBuf = crypto.scryptSync(password, salt, 64);
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

// ==================== JWT TOKEN FUNCTIONS ====================
function generateToken(username, role) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64').replace(/=/g, '');
  const payload = Buffer.from(JSON.stringify({
    username,
    role,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + TOKEN_EXPIRY
  })).toString('base64').replace(/=/g, '');
  
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64')
    .replace(/=/g, '');
  
  return `${header}.${payload}.${signature}`;
}

function verifyToken(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    
    const [header, payload, signature] = parts;
    const expectedSignature = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${payload}`)
      .digest('base64')
      .replace(/=/g, '');
    
    if (signature !== expectedSignature) return null;
    
    const decoded = JSON.parse(Buffer.from(payload, 'base64').toString());
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    
    return decoded;
  } catch (e) {
    return null;
  }
}

// ==================== DATABASE LAYER ====================
// Linolian's DB helper functions

const dbDir = path.join(__dirname, 'data');
const portfolioPath = path.join(dbDir, 'portfolios.json');
const holdingPath = path.join(dbDir, 'holdings.json');
const transactionPath = path.join(dbDir, 'transactions.json');
const userPath = path.join(dbDir, 'users.json');
const walletLogPath = path.join(dbDir, 'wallet-logs.json');

// Ensure data directory exists
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

/**
 * Read JSON file and return array
 * Linolian's core function
 */
function readDB(filePath) {
  try {
    if (!fs.existsSync(filePath)) {
      return [];
    }
    const data = fs.readFileSync(filePath, 'utf8');
    return data ? JSON.parse(data) : [];
  } catch (err) {
    console.error(`Error reading ${filePath}:`, err.message);
    return [];
  }
}

/**
 * Write JSON file with formatted output
 * Linolian's core function
 */
function writeDB(filePath, data) {
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error(`Error writing ${filePath}:`, err.message);
    return false;
  }
}

/**
 * Get next sequential ID
 * Linolian's helper function
 */
function getNextId(items) {
  if (items.length === 0) return 1;
  const maxId = Math.max(...items.map(item => item.id || 0));
  return maxId + 1;
}

// ==================== COINGECKO INTEGRATION ====================
// Ryan's CoinGecko API function + Market Ticker & Candlestick OHLC

const SYMBOL_TO_ID = {
  'BTC': 'bitcoin',
  'ETH': 'ethereum',
  'BNB': 'binancecoin',
  'SOL': 'solana',
  'ADA': 'cardano',
  'XRP': 'ripple',
  'DOGE': 'dogecoin',
  'MATIC': 'matic-network',
  'LTC': 'litecoin',
  'AVAX': 'avalanche-2',
  'SHIB': 'shiba-inu',
  'LINK': 'chainlink',
  'USDC': 'usd-coin',
  'USDT': 'tether',
  'DAI': 'dai',
};

const COIN_NAMES = {
  BTC: 'Bitcoin',
  ETH: 'Ethereum',
  BNB: 'BNB',
  SOL: 'Solana',
  ADA: 'Cardano',
  XRP: 'XRP',
  DOGE: 'Dogecoin',
  MATIC: 'Polygon',
  LTC: 'Litecoin',
  AVAX: 'Avalanche',
  LINK: 'Chainlink',
};

const FALLBACK_PRICES = {
  BTC: 94250,
  ETH: 3420,
  BNB: 645,
  SOL: 215,
  ADA: 0.98,
  XRP: 2.15,
  DOGE: 0.36,
  MATIC: 0.58,
  LTC: 108,
  AVAX: 42.5,
  SHIB: 0.000024,
  LINK: 21.8,
  USDC: 1,
  USDT: 1,
  DAI: 1,
};

const marketCache = {
  prices: { data: {}, expiresAt: 0 },
  ticker: { data: null, expiresAt: 0 },
  ohlc: new Map(),
};

/**
 * Fetch real-time price from CoinGecko (with short cache & fail-safe fallback)
 */
async function fetchCoinGeckoPrice(symbols) {
  const uniqueSymbols = [...new Set(symbols.map(s => s.toUpperCase()))];
  if (uniqueSymbols.length === 0) return {};

  const now = Date.now();
  if (now < marketCache.prices.expiresAt && uniqueSymbols.every(s => marketCache.prices.data[s] !== undefined)) {
    const cached = {};
    uniqueSymbols.forEach(s => { cached[s] = marketCache.prices.data[s]; });
    return cached;
  }

  try {
    const ids = uniqueSymbols
      .map(sym => SYMBOL_TO_ID[sym] || sym.toLowerCase())
      .join(',');

    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`,
      { method: 'GET' }
    );

    if (!response.ok) {
      throw new Error(`CoinGecko API error: ${response.status}`);
    }

    const data = await response.json();
    const prices = {};

    uniqueSymbols.forEach(sym => {
      const geckoId = SYMBOL_TO_ID[sym] || sym.toLowerCase();
      if (data[geckoId] && typeof data[geckoId].usd === 'number') {
        prices[sym] = data[geckoId].usd;
        marketCache.prices.data[sym] = data[geckoId].usd;
      } else if (FALLBACK_PRICES[sym] !== undefined) {
        prices[sym] = FALLBACK_PRICES[sym];
      }
    });
    marketCache.prices.expiresAt = now + 8000;
    return prices;
  } catch (err) {
    console.error('CoinGecko fetch error:', err.message);
    const fallback = {};
    uniqueSymbols.forEach(sym => {
      fallback[sym] = marketCache.prices.data[sym] ?? FALLBACK_PRICES[sym] ?? 0;
    });
    return fallback;
  }
}

/**
 * Fetch market ticker with 24h change for top coins
 */
async function fetchCoinGeckoTicker() {
  const now = Date.now();
  if (marketCache.ticker.data && now < marketCache.ticker.expiresAt) {
    return marketCache.ticker.data;
  }

  const symbols = ['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'ADA', 'DOGE', 'AVAX', 'LINK'];
  const ids = symbols.map(s => SYMBOL_TO_ID[s]).join(',');

  try {
    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_24hr_change=true`,
      { method: 'GET' }
    );
    if (!response.ok) {
      throw new Error(`CoinGecko Ticker error: ${response.status}`);
    }
    const data = await response.json();
    const items = symbols.map(sym => {
      const id = SYMBOL_TO_ID[sym];
      const entry = data[id] || {};
      const price = typeof entry.usd === 'number' ? entry.usd : FALLBACK_PRICES[sym];
      const change24h = typeof entry.usd_24h_change === 'number' ? Math.round(entry.usd_24h_change * 100) / 100 : 0;
      marketCache.prices.data[sym] = price;
      return { symbol: sym, name: COIN_NAMES[sym] || sym, price, change24h };
    });
    const result = { source: 'coingecko', fetchedAt: new Date().toISOString(), coins: items };
    marketCache.ticker = { data: result, expiresAt: now + 8000 };
    return result;
  } catch (err) {
    console.error('CoinGecko ticker fallback:', err.message);
    const fallbackChanges = { BTC: 2.45, ETH: 3.18, BNB: 1.12, SOL: 4.65, XRP: -1.24, ADA: 0.85, DOGE: 5.12, AVAX: -0.64, LINK: 2.05 };
    return {
      source: 'fallback',
      fetchedAt: new Date().toISOString(),
      coins: symbols.map(sym => ({
        symbol: sym,
        name: COIN_NAMES[sym] || sym,
        price: marketCache.prices.data[sym] ?? FALLBACK_PRICES[sym],
        change24h: fallbackChanges[sym] ?? 0,
      })),
    };
  }
}

/**
 * Generate deterministic fail-safe OHLC candles if external market APIs are unavailable
 */
function generateFallbackOHLC(symbol, intervalOrDays, anchorPrice) {
  const stepMap = { '1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1d': 86400 };
  const isInterval = typeof intervalOrDays === 'string' && stepMap[intervalOrDays];
  const count = isInterval ? 60 : (Number(intervalOrDays) <= 1 ? 24 : Number(intervalOrDays) <= 7 ? 42 : 56);
  const stepSec = isInterval
    ? stepMap[intervalOrDays]
    : Math.floor((Math.max(1, Number(intervalOrDays) || 7) * 86400) / count);
  const nowSec = Math.floor(Date.now() / 1000);
  const candles = [];
  let price = anchorPrice * (isInterval && intervalOrDays === '1m' ? 0.994 : 0.95);
  const seedBase = symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const volatility = isInterval && intervalOrDays === '1m' ? 0.0022 : 0.015;

  for (let i = 0; i < count; i++) {
    const time = nowSec - (count - i) * stepSec;
    const wave = Math.sin((i + seedBase) * 0.55) * volatility + Math.cos((i * 1.3 + seedBase) * 0.25) * (volatility * 0.65);
    const drift = (anchorPrice - price) / Math.max(1, count - i);
    const open = price;
    const close = i === count - 1 ? anchorPrice : Math.max(0.0001, open * (1 + wave) + drift * 0.45);
    const wickSpread = volatility * 0.65;
    const wickHigh = Math.max(open, close) * (1 + wickSpread * (0.4 + Math.abs(Math.sin(i + seedBase))));
    const wickLow = Math.min(open, close) * (1 - wickSpread * (0.4 + Math.abs(Math.cos(i + seedBase))));

    const decimals = anchorPrice < 1 ? 5 : anchorPrice < 50 ? 3 : 2;
    const round = v => Number(v.toFixed(decimals));
    candles.push({
      time,
      open: round(open),
      high: round(wickHigh),
      low: round(wickLow),
      close: round(close),
    });
    price = close;
  }
  return candles;
}

/**
 * Fetch real-time intraday/daily OHLC candlestick data
 * Uses Binance Public Market Data for 1m/5m/15m/1h (official free public API, no key required)
 * and CoinGecko OHLC for multi-day views, with automatic fail-safe fallback.
 */
async function fetchMarketOHLC(symbol = 'BTC', intervalOrDays = '7') {
  const sym = symbol.toUpperCase();
  const rawParam = String(intervalOrDays || '7').toLowerCase();
  const intradayIntervals = ['1m', '5m', '15m', '1h'];
  const isIntraday = intradayIntervals.includes(rawParam);
  const validDays = [1, 7, 14, 30, 90].includes(Number(rawParam)) ? Number(rawParam) : 7;
  const cacheKey = `${sym}:${isIntraday ? rawParam : validDays}`;
  const cacheTTL = isIntraday && rawParam === '1m' ? 1500 : isIntraday ? 3000 : 45000;

  const now = Date.now();
  const cached = marketCache.ohlc.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    return cached.data;
  }

  // Try Binance Public Market Data for real 1m/5m/15m/1h candles
  if (isIntraday) {
    try {
      const binanceSymbol = `${sym}USDT`;
      const response = await fetch(
        `https://data-api.binance.vision/api/v3/klines?symbol=${binanceSymbol}&interval=${rawParam}&limit=80`,
        { method: 'GET' }
      );
      if (!response.ok) {
        throw new Error(`Binance klines error: ${response.status}`);
      }
      const raw = await response.json();
      if (!Array.isArray(raw) || raw.length === 0) {
        throw new Error('Empty Binance klines response');
      }
      const candles = raw.map(k => ({
        time: Math.floor(Number(k[0]) / 1000),
        open: Number(k[1]),
        high: Number(k[2]),
        low: Number(k[3]),
        close: Number(k[4]),
      }));
      const lastClose = candles[candles.length - 1]?.close;
      if (lastClose) marketCache.prices.data[sym] = lastClose;

      const result = {
        symbol: sym,
        name: COIN_NAMES[sym] || sym,
        interval: rawParam,
        source: 'binance',
        fetchedAt: new Date().toISOString(),
        candles,
      };
      marketCache.ohlc.set(cacheKey, { data: result, expiresAt: now + cacheTTL });
      return result;
    } catch (err) {
      console.error(`Binance ${rawParam} fallback (${sym}):`, err.message);
    }
  }

  // CoinGecko OHLC for multi-day or fallback when intraday source unavailable
  const geckoId = SYMBOL_TO_ID[sym] || sym.toLowerCase();
  const cgDays = isIntraday ? 1 : validDays;
  try {
    const response = await fetch(
      `https://api.coingecko.com/api/v3/coins/${geckoId}/ohlc?vs_currency=usd&days=${cgDays}`,
      { method: 'GET' }
    );
    if (!response.ok) {
      throw new Error(`CoinGecko OHLC error: ${response.status}`);
    }
    const raw = await response.json();
    if (!Array.isArray(raw) || raw.length === 0) {
      throw new Error('Empty OHLC response');
    }
    const candles = raw.map(([timeMs, open, high, low, close]) => ({
      time: Math.floor(timeMs / 1000),
      open,
      high,
      low,
      close,
    }));
    const result = {
      symbol: sym,
      name: COIN_NAMES[sym] || sym,
      interval: isIntraday ? rawParam : `${validDays}d`,
      days: cgDays,
      source: 'coingecko',
      fetchedAt: new Date().toISOString(),
      candles,
    };
    marketCache.ohlc.set(cacheKey, { data: result, expiresAt: now + cacheTTL });
    return result;
  } catch (err) {
    console.error(`OHLC fallback (${sym}):`, err.message);
    const livePrices = await fetchCoinGeckoPrice([sym]);
    const anchor = livePrices[sym] ?? marketCache.prices.data[sym] ?? FALLBACK_PRICES[sym] ?? 100;
    return {
      symbol: sym,
      name: COIN_NAMES[sym] || sym,
      interval: isIntraday ? rawParam : `${validDays}d`,
      days: cgDays,
      source: 'fallback',
      fetchedAt: new Date().toISOString(),
      candles: generateFallbackOHLC(sym, isIntraday ? rawParam : cgDays, anchor),
    };
  }
}

// ==================== GRAPHQL INTEGRATION ====================
// Abdul's GraphQL schema and middleware

const { GraphQLSchema, GraphQLObjectType, GraphQLList, GraphQLNonNull, GraphQLInt, GraphQLString, GraphQLFloat } = require('graphql');

const QueryType = new GraphQLObjectType({
  name: 'Query',
  fields: {
    portfolios: {
      type: new GraphQLList(PortfolioType),
      resolve: (_, args, context) => resolvers.Query.portfolios(_, args, context),
    },
    portfolio: {
      type: PortfolioType,
      args: { id: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Query.portfolio(_, args, context),
    },
    holdings: {
      type: new GraphQLList(HoldingType),
      resolve: (_, args, context) => resolvers.Query.holdings(_, args, context),
    },
    holdingsByPortfolio: {
      type: new GraphQLList(HoldingType),
      args: { portfolioId: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Query.holdingsByPortfolio(_, args, context),
    },
    holding: {
      type: HoldingType,
      args: { id: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Query.holding(_, args, context),
    },
    transactions: {
      type: new GraphQLList(TransactionType),
      resolve: (_, args, context) => resolvers.Query.transactions(_, args, context),
    },
    transactionsByHolding: {
      type: new GraphQLList(TransactionType),
      args: { holdingId: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Query.transactionsByHolding(_, args, context),
    },
    portfolioValue: {
      type: PortfolioValueType,
      args: { portfolioId: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Query.portfolioValue(_, args, context),
    },
    portfolioPerformance: {
      type: PortfolioPerformanceType,
      args: { portfolioId: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Query.portfolioPerformance(_, args, context),
    },
    currentPrice: {
      type: CurrentPriceType,
      args: { holdingId: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Query.currentPrice(_, args, context),
    },
  },
});

const MutationType = new GraphQLObjectType({
  name: 'Mutation',
  fields: {
    createPortfolio: {
      type: PortfolioType,
      args: {
        name: { type: new GraphQLNonNull(GraphQLString) },
        description: { type: GraphQLString },
      },
      resolve: (_, args, context) => resolvers.Mutation.createPortfolio(_, args, context),
    },
    deletePortfolio: {
      type: PortfolioType,
      args: { id: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Mutation.deletePortfolio(_, args, context),
    },
    createHolding: {
      type: HoldingType,
      args: {
        portfolioId: { type: new GraphQLNonNull(GraphQLInt) },
        symbol: { type: new GraphQLNonNull(GraphQLString) },
        quantity: { type: new GraphQLNonNull(GraphQLFloat) },
        purchasePrice: { type: GraphQLFloat },
      },
      resolve: (_, args, context) => resolvers.Mutation.createHolding(_, args, context),
    },
    updateHolding: {
      type: HoldingType,
      args: {
        id: { type: new GraphQLNonNull(GraphQLInt) },
        quantity: { type: GraphQLFloat },
        purchasePrice: { type: GraphQLFloat },
      },
      resolve: (_, args, context) => resolvers.Mutation.updateHolding(_, args, context),
    },
    deleteHolding: {
      type: HoldingType,
      args: { id: { type: new GraphQLNonNull(GraphQLInt) } },
      resolve: (_, args, context) => resolvers.Mutation.deleteHolding(_, args, context),
    },
    createTransaction: {
      type: TransactionType,
      args: {
        holdingId: { type: new GraphQLNonNull(GraphQLInt) },
        type: { type: new GraphQLNonNull(GraphQLString) },
        quantity: { type: new GraphQLNonNull(GraphQLFloat) },
        price: { type: new GraphQLNonNull(GraphQLFloat) },
        transactionDate: { type: GraphQLString },
        notes: { type: GraphQLString },
      },
      resolve: (_, args, context) => resolvers.Mutation.createTransaction(_, args, context),
    },
  },
});

const schema = new GraphQLSchema({
  query: QueryType,
  mutation: MutationType,
});

// ==================== REQUEST HANDLERS ====================

/**
 * Parse JSON body from request
 */
function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (err) {
        reject(new Error('Invalid JSON body'));
      }
    });
  });
}

/**
 * Send JSON response
 */
function sendResponse(res, statusCode, data, version = '2') {
  // Transform response based on version
  const transformedData = transformResponse(data, version);

  // Add Sunset header for v1 (indicating deprecation)
  if (version === '1') {
    res.setHeader('Sunset', 'Sun, 31 Dec 2026 23:59:59 GMT');
    res.setHeader('Warning', '299 - "Deprecation: API v1 will be discontinued on 2026-12-31"');
  }

  res.writeHead(statusCode, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(transformedData, null, 2));
}

/**
 * Send error response
 */
function sendError(res, statusCode, message, version = '2') {
  sendResponse(res, statusCode, { error: message }, version);
}

// ==================== PORTFOLIO ENDPOINTS ====================
// Abdul's CRUD handlers

/**
 * Ensure users.json exists with scrypt-hashed demo accounts (admin & traders)
 */
function ensureUsersSeeded() {
  const defaultUsers = [
    {
      id: 1,
      username: 'admin',
      displayName: 'Admin Kelompok 7',
      passwordHash: hashPassword('admin123'),
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
    },
    {
      id: 2,
      username: 'user',
      displayName: 'Trader Lino',
      passwordHash: hashPassword('user123'),
      role: 'user',
      status: 'active',
      createdAt: new Date().toISOString(),
    },
    {
      id: 3,
      username: 'budi',
      displayName: 'Trader Budi',
      passwordHash: hashPassword('budi123'),
      role: 'user',
      status: 'active',
      createdAt: new Date().toISOString(),
    },
  ];

  if (fs.existsSync(userPath)) {
    const existing = readDB(userPath);
    if (Array.isArray(existing) && existing.length > 0) {
      let dirty = false;
      existing.forEach(u => {
        if (!u.status) { u.status = 'active'; dirty = true; }
        if (u.username === 'user' && u.displayName === 'Trader User') {
          u.displayName = 'Trader Lino';
          dirty = true;
        }
      });
      defaultUsers.forEach(def => {
        if (!existing.some(u => u.username === def.username)) {
          existing.push({ ...def, id: getNextId(existing) });
          dirty = true;
        }
      });
      if (dirty) writeDB(userPath, existing);
      return existing;
    }
  }
  writeDB(userPath, defaultUsers);
  return defaultUsers;
}

ensureUsersSeeded();

/**
 * Helper: ensure a user has a personal portfolio (1 user = 1 portfolio)
 */
function ensureUserPortfolio(username, displayName, initialCash = 5000) {
  const portfolios = readDB(portfolioPath);
  let pf = portfolios.find(p => p.ownerUsername === username);
  if (pf) return pf;

  pf = {
    id: getNextId(portfolios),
    name: `${displayName || username} Portfolio`,
    description: `Portfolio pribadi milik ${displayName || username}`,
    ownerUsername: username,
    cashBalance: Number(initialCash) || 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  portfolios.push(pf);
  writeDB(portfolioPath, portfolios);
  return pf;
}

/**
 * Helper: verify ownership for user role
 */
function canAccessPortfolio(user, portfolio) {
  if (!portfolio) return false;
  if (user.role === 'admin') return true;
  return portfolio.ownerUsername === user.username;
}

/**
 * POST /v2/login
 * Authenticate user with API Key + hashed password and issue JWT
 */
async function handleLogin(req, res, body) {
  const apiKey = req.headers['x-api-key'];
  if (apiKey !== API_KEY) {
    return sendError(res, 401, 'Invalid or missing API key');
  }

  const { username, password } = body;
  if (!username || !password) {
    return sendError(res, 400, 'Username and password required');
  }

  const users = ensureUsersSeeded();
  const user = users.find(u => u.username === username);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return sendError(res, 401, 'Invalid credentials');
  }

  if (user.status === 'frozen') {
    return sendError(res, 403, 'Akun Anda sedang dibekukan oleh Admin');
  }

  let portfolioId = null;
  if (user.role === 'user') {
    const pf = ensureUserPortfolio(user.username, user.displayName, 5000);
    portfolioId = pf.id;
  }

  const token = generateToken(user.username, user.role);
  return sendResponse(res, 200, {
    status: 200,
    token,
    expiresIn: TOKEN_EXPIRY,
    username: user.username,
    displayName: user.displayName || user.username,
    role: user.role,
    accountStatus: user.status || 'active',
    portfolioId,
  });
}

/**
 * POST /v2/register
 * Public registration for new trader user (automatically provisions 1 personal portfolio)
 */
async function handleRegister(req, res, body) {
  const username = (body.username || '').trim().toLowerCase();
  const password = body.password || '';
  const displayName = (body.displayName || username).trim();

  if (!username || !password || username.length < 3 || password.length < 4) {
    return sendError(res, 400, 'Username (min 3 karakter) dan password (min 4 karakter) wajib diisi');
  }
  if (!/^[a-z0-9_]+$/.test(username)) {
    return sendError(res, 400, 'Username hanya boleh huruf kecil, angka, dan underscore');
  }

  const users = ensureUsersSeeded();
  if (users.find(u => u.username === username)) {
    return sendError(res, 400, 'Username sudah terdaftar');
  }

  const newUser = {
    id: getNextId(users),
    username,
    displayName,
    passwordHash: hashPassword(password),
    role: 'user',
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  users.push(newUser);
  writeDB(userPath, users);

  const pf = ensureUserPortfolio(username, displayName, 5000);
  const logs = readDB(walletLogPath);
  logs.push({
    id: getNextId(logs),
    portfolioId: pf.id,
    username,
    type: 'topup',
    amountUsd: 5000,
    destination: 'Modal Awal Registrasi',
    notes: 'Bonus saldo awal akun baru',
    executedBy: 'system',
    createdAt: new Date().toISOString(),
  });
  writeDB(walletLogPath, logs);

  const token = generateToken(newUser.username, newUser.role);
  return sendResponse(res, 201, {
    status: 201,
    token,
    expiresIn: TOKEN_EXPIRY,
    username: newUser.username,
    displayName: newUser.displayName,
    role: newUser.role,
    accountStatus: newUser.status,
    portfolioId: pf.id,
  });
}

/**
 * Create new portfolio
 */
async function handleCreatePortfolio(req, res, body, version = '2') {
  if (!body.name) {
    return sendError(res, 400, 'Portfolio name is required', version);
  }

  const portfolios = readDB(portfolioPath);
  const portfolio = {
    id: getNextId(portfolios),
    name: body.name,
    description: body.description || '',
    ownerUsername: body.ownerUsername || req.user?.username || 'admin',
    cashBalance: body.cashBalance !== undefined ? Number(body.cashBalance) : 10000,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  portfolios.push(portfolio);
  writeDB(portfolioPath, portfolios);

  sendResponse(res, 201, portfolio, version);
}

/**
 * GET /portfolios
 * Admin sees all portfolios; User sees only their own personal portfolio
 */
function handleGetPortfolios(req, res, version = '2') {
  const portfolios = readDB(portfolioPath);
  const scoped = req.user?.role === 'user'
    ? portfolios.filter(p => p.ownerUsername === req.user.username)
    : portfolios;
  sendResponse(res, 200, scoped, version);
}

/**
 * GET /portfolios/:id
 * Get single portfolio (scoped by ownership for user)
 */
function handleGetPortfolioById(req, res, portfolioId, version = '2') {
  const portfolios = readDB(portfolioPath);
  const portfolio = portfolios.find(p => p.id === portfolioId);

  if (!portfolio) {
    return sendError(res, 404, 'Portfolio not found', version);
  }
  if (!canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only access your own portfolio', version);
  }

  sendResponse(res, 200, portfolio, version);
}

/**
 * DELETE /portfolios/:id
 * Delete portfolio (and associated holdings/transactions)
 */
function handleDeletePortfolio(req, res, portfolioId, version = '2') {
  const portfolios = readDB(portfolioPath);
  const holdings = readDB(holdingPath);
  const transactions = readDB(transactionPath);

  const index = portfolios.findIndex(p => p.id === portfolioId);
  if (index === -1) {
    return sendError(res, 404, 'Portfolio not found', version);
  }

  portfolios.splice(index, 1);

  // Delete associated holdings and transactions
  const holdingIds = holdings
    .filter(h => h.portfolioId === portfolioId)
    .map(h => h.id);

  const filteredHoldings = holdings.filter(h => h.portfolioId !== portfolioId);
  const filteredTransactions = transactions.filter(
    t => !holdingIds.includes(t.holdingId)
  );

  writeDB(portfolioPath, portfolios);
  writeDB(holdingPath, filteredHoldings);
  writeDB(transactionPath, filteredTransactions);

  sendResponse(res, 200, { message: 'Portfolio deleted successfully' }, version);
}

// ==================== HOLDING ENDPOINTS ====================
// Abdul's holding CRUD handlers

/**
 * POST /holdings
 * Add cryptocurrency holding to portfolio
 */
async function handleCreateHolding(req, res, body, version = '2') {
  if (!body.portfolioId || !body.symbol || body.quantity === undefined) {
    return sendError(res, 400, 'portfolioId, symbol, and quantity are required', version);
  }

  const portfolios = readDB(portfolioPath);
  const portfolio = portfolios.find(p => p.id === Number(body.portfolioId));
  if (!portfolio) {
    return sendError(res, 404, 'Portfolio not found', version);
  }
  if (!canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only modify your own portfolio', version);
  }

  const holdings = readDB(holdingPath);
  const holding = {
    id: getNextId(holdings),
    portfolioId: Number(body.portfolioId),
    symbol: body.symbol.toUpperCase(),
    quantity: Number(body.quantity),
    purchasePrice: Number(body.purchasePrice) || 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  holdings.push(holding);
  writeDB(holdingPath, holdings);

  sendResponse(res, 201, holding, version);
}

/**
 * GET /portfolios/:id/holdings
 * Get all holdings in a portfolio
 */
function handleGetHoldings(req, res, portfolioId, version = '2') {
  const portfolios = readDB(portfolioPath);
  const portfolio = portfolios.find(p => p.id === portfolioId);
  if (!portfolio) {
    return sendError(res, 404, 'Portfolio not found', version);
  }
  if (!canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only view your own portfolio', version);
  }
  const holdings = readDB(holdingPath);
  const portfolioHoldings = holdings.filter(h => h.portfolioId === portfolioId);
  sendResponse(res, 200, portfolioHoldings, version);
}

/**
 * PUT /holdings/:id
 * Update holding (quantity or purchase price)
 */
async function handleUpdateHolding(req, res, holdingId, body, version = '2') {
  const holdings = readDB(holdingPath);
  const holding = holdings.find(h => h.id === holdingId);

  if (!holding) {
    return sendError(res, 404, 'Holding not found', version);
  }

  const portfolio = readDB(portfolioPath).find(p => p.id === holding.portfolioId);
  if (portfolio && !canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only modify your own portfolio', version);
  }

  if (body.quantity !== undefined) {
    holding.quantity = Number(body.quantity);
  }
  if (body.purchasePrice !== undefined) {
    holding.purchasePrice = Number(body.purchasePrice);
  }

  holding.updatedAt = new Date().toISOString();
  writeDB(holdingPath, holdings);

  sendResponse(res, 200, holding, version);
}

/**
 * DELETE /holdings/:id
 * Delete holding (and associated transactions)
 */
function handleDeleteHolding(req, res, holdingId, version = '2') {
  const holdings = readDB(holdingPath);
  const transactions = readDB(transactionPath);

  const index = holdings.findIndex(h => h.id === holdingId);
  if (index === -1) {
    return sendError(res, 404, 'Holding not found', version);
  }

  const portfolio = readDB(portfolioPath).find(p => p.id === holdings[index].portfolioId);
  if (portfolio && !canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only modify your own portfolio', version);
  }

  holdings.splice(index, 1);

  // Delete associated transactions
  const filteredTransactions = transactions.filter(
    t => t.holdingId !== holdingId
  );
  writeDB(holdingPath, holdings);
  writeDB(transactionPath, filteredTransactions);

  sendResponse(res, 200, { message: 'Holding deleted successfully' }, version);
}

// ==================== TRANSACTION ENDPOINTS ====================
// Abdullah's transaction handlers

/**
 * POST /transactions
 * Record a buy/sell transaction
 */
async function handleCreateTransaction(req, res, body, version = '2') {
  if (!body.holdingId || !body.type || body.quantity === undefined || body.price === undefined) {
    return sendError(res, 400, 'holdingId, type, quantity, and price are required', version);
  }

  if (!['buy', 'sell'].includes(body.type)) {
    return sendError(res, 400, 'Type must be "buy" or "sell"', version);
  }

  const qty = Number(body.quantity);
  const price = Number(body.price);
  if (isNaN(qty) || qty <= 0 || isNaN(price) || price < 0) {
    return sendError(res, 400, 'Quantity must be > 0 and price must be >= 0', version);
  }

  const holdings = readDB(holdingPath);
  const holding = holdings.find(h => h.id === Number(body.holdingId));
  if (!holding) {
    return sendError(res, 404, 'Holding not found', version);
  }

  const portfolios = readDB(portfolioPath);
  const portfolio = portfolios.find(p => p.id === holding.portfolioId);
  if (portfolio && !canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only trade on your own portfolio', version);
  }

  if (body.type === 'sell' && holding.quantity < qty) {
    return sendError(res, 400, `Insufficient ${holding.symbol} quantity to sell (available: ${holding.quantity})`, version);
  }

  const totalValue = Math.round(qty * price * 100) / 100;
  if (body.type === 'buy') {
    if (portfolio && typeof portfolio.cashBalance === 'number' && portfolio.cashBalance < totalValue) {
      return sendError(res, 400, `Saldo USD tidak cukup ($${portfolio.cashBalance.toFixed(2)} tersedia, butuh $${totalValue.toFixed(2)})`);
    }
    if (portfolio) {
      portfolio.cashBalance = Math.round(((portfolio.cashBalance || 0) - totalValue) * 100) / 100;
      portfolio.updatedAt = new Date().toISOString();
      writeDB(portfolioPath, portfolios);
    }
    const prevValue = holding.quantity * (holding.purchasePrice || 0);
    const newQty = Number((holding.quantity + qty).toFixed(8));
    holding.purchasePrice = newQty > 0 ? Math.round(((prevValue + qty * price) / newQty) * 100) / 100 : price;
    holding.quantity = newQty;
  } else {
    if (portfolio) {
      portfolio.cashBalance = Math.round(((portfolio.cashBalance || 0) + totalValue) * 100) / 100;
      portfolio.updatedAt = new Date().toISOString();
      writeDB(portfolioPath, portfolios);
    }
    holding.quantity = Math.max(0, Number((holding.quantity - qty).toFixed(8)));
  }
  holding.updatedAt = new Date().toISOString();
  writeDB(holdingPath, holdings);

  const transactions = readDB(transactionPath);
  const transaction = {
    id: getNextId(transactions),
    holdingId: Number(body.holdingId),
    type: body.type,
    quantity: qty,
    price: price,
    transactionDate: body.transactionDate || new Date().toISOString(),
    notes: body.notes || '',
    executedBy: req.user?.username || 'system',
    createdAt: new Date().toISOString(),
  };

  transactions.push(transaction);
  writeDB(transactionPath, transactions);

  sendResponse(res, 201, {
    ...transaction,
    updatedHolding: holding,
    cashBalance: portfolio ? portfolio.cashBalance : null,
  });
}

/**
 * POST /v2/trade
 * Smart Buy/Sell by symbol (auto-creates holding on buy if user doesn't hold that coin yet)
 */
async function handleSmartTrade(req, res, body) {
  const { symbol, type, quantity, price, notes } = body;
  if (!symbol || !type || quantity === undefined || price === undefined) {
    return sendError(res, 400, 'symbol, type, quantity, and price are required');
  }
  if (!['buy', 'sell'].includes(type)) {
    return sendError(res, 400, 'Type must be "buy" or "sell"');
  }

  const portfolios = readDB(portfolioPath);
  let portfolio = body.portfolioId
    ? portfolios.find(p => p.id === Number(body.portfolioId))
    : portfolios.find(p => p.ownerUsername === req.user.username);

  if (!portfolio) {
    return sendError(res, 404, 'Portfolio not found');
  }
  if (!canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only trade on your own portfolio');
  }

  const sym = symbol.toUpperCase();
  const qty = Number(quantity);
  const unitPrice = Number(price);
  if (isNaN(qty) || qty <= 0 || isNaN(unitPrice) || unitPrice < 0) {
    return sendError(res, 400, 'Quantity must be > 0 and price must be >= 0');
  }

  const holdings = readDB(holdingPath);
  let holding = holdings.find(h => h.portfolioId === portfolio.id && h.symbol.toUpperCase() === sym);

  if (type === 'sell') {
    if (!holding || holding.quantity < qty) {
      return sendError(res, 400, `Saldo koin ${sym} tidak mencukupi (tersedia: ${holding ? holding.quantity : 0})`);
    }
  } else if (!holding) {
    holding = {
      id: getNextId(holdings),
      portfolioId: portfolio.id,
      symbol: sym,
      quantity: 0,
      purchasePrice: unitPrice,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    holdings.push(holding);
    writeDB(holdingPath, holdings);
  }

  return await handleCreateTransaction(req, res, {
    holdingId: holding.id,
    type,
    quantity: qty,
    price: unitPrice,
    notes: notes || `${type.toUpperCase()} ${sym} via Web Terminal`,
  });
}

/**
 * GET /holdings/:id/transactions
 * Get all transactions for a holding
 */
function handleGetTransactions(req, res, holdingId, version = '2') {
  const holdings = readDB(holdingPath);
  const holding = holdings.find(h => h.id === holdingId);
  if (!holding) {
    return sendError(res, 404, 'Holding not found', version);
  }
  const portfolio = readDB(portfolioPath).find(p => p.id === holding.portfolioId);
  if (portfolio && !canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only view transactions on your own portfolio', version);
  }
  const transactions = readDB(transactionPath);
  const holdingTransactions = transactions.filter(t => t.holdingId === holdingId);
  sendResponse(res, 200, holdingTransactions, version);
}

// ==================== PERFORMANCE & CALCULATION ENDPOINTS ====================
// Abdullah's core calculation logic

/**
 * GET /holdings/:id/current-price
 * Get current price from CoinGecko
 * Ryan's responsibility (live price fetch)
 */
async function handleGetCurrentPrice(req, res, holdingId, version = '2') {
  const holdings = readDB(holdingPath);
  const holding = holdings.find(h => h.id === holdingId);

  if (!holding) {
    return sendError(res, 404, 'Holding not found', version);
  }
  const portfolio = readDB(portfolioPath).find(p => p.id === holding.portfolioId);
  if (portfolio && !canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only access your own portfolio', version);
  }

  const prices = await fetchCoinGeckoPrice([holding.symbol]);
  const currentPrice = prices[holding.symbol.toUpperCase()] || 0;

  sendResponse(res, 200, {
    symbol: holding.symbol,
    currentPrice,
    fetchedAt: new Date().toISOString(),
  }, version);
}

/**
 * GET /portfolios/:id/value
 * Calculate total portfolio value (invested vs current)
 * Ryan's endpoint for portfolio summary
 */
async function handleGetPortfolioValue(req, res, portfolioId, version = '2') {
  const portfolios = readDB(portfolioPath);
  const portfolio = portfolios.find(p => p.id === portfolioId);
  if (!portfolio) {
    return sendError(res, 404, 'Portfolio not found', version);
  }
  if (!canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only access your own portfolio', version);
  }

  const holdings = readDB(holdingPath);
  const portfolioHoldings = holdings.filter(h => h.portfolioId === portfolioId);

  if (portfolioHoldings.length === 0) {
    return sendResponse(res, 200, {
      portfolioId,
      totalInvested: 0,
      totalCurrentValue: 0,
      totalGainLoss: 0,
      totalGainLossPercent: 0,
      holdings: [],
    }, version);
  }

  const symbols = portfolioHoldings.map(h => h.symbol);
  const prices = await fetchCoinGeckoPrice(symbols);

  let totalInvested = 0;
  let totalCurrentValue = 0;

  const holdingValues = portfolioHoldings.map(holding => {
    const invested = holding.quantity * holding.purchasePrice;
    const currentPrice = prices[holding.symbol.toUpperCase()] || 0;
    const currentValue = holding.quantity * currentPrice;
    const gainLoss = currentValue - invested;
    const gainLossPercent = invested > 0 ? (gainLoss / invested) * 100 : 0;

    totalInvested += invested;
    totalCurrentValue += currentValue;

    return {
      holdingId: holding.id,
      symbol: holding.symbol,
      quantity: holding.quantity,
      purchasePrice: holding.purchasePrice,
      currentPrice,
      invested,
      currentValue,
      gainLoss,
      gainLossPercent: Math.round(gainLossPercent * 100) / 100,
    };
  });

  const totalGainLoss = totalCurrentValue - totalInvested;
  const totalGainLossPercent = totalInvested > 0 ? (totalGainLoss / totalInvested) * 100 : 0;

  sendResponse(res, 200, {
    portfolioId,
    totalInvested: Math.round(totalInvested * 100) / 100,
    totalCurrentValue: Math.round(totalCurrentValue * 100) / 100,
    totalGainLoss: Math.round(totalGainLoss * 100) / 100,
    totalGainLossPercent: Math.round(totalGainLossPercent * 100) / 100,
    fetchedAt: new Date().toISOString(),
    holdings: holdingValues,
  }, version);
}

/**
 * GET /portfolios/:id/performance
 * Advanced performance metrics
 * Abdullah's main calculation endpoint
 */
async function handleGetPerformance(req, res, portfolioId, version = '2') {
  const portfolios = readDB(portfolioPath);
  const portfolio = portfolios.find(p => p.id === portfolioId);
  if (!portfolio) {
    return sendError(res, 404, 'Portfolio not found', version);
  }
  if (!canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: you can only access your own portfolio', version);
  }

  const holdings = readDB(holdingPath);
  const transactions = readDB(transactionPath);

  const portfolioHoldings = holdings.filter(h => h.portfolioId === portfolioId);

  if (portfolioHoldings.length === 0) {
    return sendResponse(res, 200, {
      portfolioId,
      ownerUsername: portfolio.ownerUsername || null,
      cashBalance: portfolio.cashBalance ?? 0,
      summary: {
        totalInvested: 0,
        totalCurrentValue: 0,
        totalGainLoss: 0,
        totalGainLossPercent: 0,
      },
      holdings: [],
    }, version);
  }

  const symbols = portfolioHoldings.map(h => h.symbol);
  const prices = await fetchCoinGeckoPrice(symbols);

  let totalInvested = 0;
  let totalCurrentValue = 0;

  const holdingPerformance = portfolioHoldings.map(holding => {
    const holdingTransactions = transactions.filter(t => t.holdingId === holding.id);

    // Calculate invested amount (all buy transactions)
    let investedAmount = 0;
    let totalQuantityBought = 0;

    if (holdingTransactions.length === 0) {
      investedAmount = holding.quantity * holding.purchasePrice;
      totalQuantityBought = holding.quantity;
    } else {
      holdingTransactions
        .filter(t => t.type === 'buy')
        .forEach(t => {
          investedAmount += t.quantity * t.price;
          totalQuantityBought += t.quantity;
        });

      // Deduct sold quantities
      holdingTransactions
        .filter(t => t.type === 'sell')
        .forEach(t => {
          investedAmount -= t.quantity * t.price;
        });
    }

    const currentPrice = prices[holding.symbol.toUpperCase()] || 0;
    const currentValue = holding.quantity * currentPrice;
    const gainLoss = currentValue - investedAmount;
    const gainLossPercent = investedAmount > 0 ? (gainLoss / investedAmount) * 100 : 0;

    const avgCostPerUnit = holding.quantity > 0 ? investedAmount / holding.quantity : holding.purchasePrice || 0;

    totalInvested += investedAmount;
    totalCurrentValue += currentValue;

    return {
      holdingId: holding.id,
      symbol: holding.symbol,
      quantity: holding.quantity,
      currentPrice,
      averageCostPerUnit: Math.round(avgCostPerUnit * 100) / 100,
      investedAmount: Math.round(investedAmount * 100) / 100,
      currentValue: Math.round(currentValue * 100) / 100,
      gainLoss: Math.round(gainLoss * 100) / 100,
      gainLossPercent: Math.round(gainLossPercent * 100) / 100,
      transactionCount: holdingTransactions.length,
    };
  });

  const totalGainLoss = totalCurrentValue - totalInvested;
  const totalGainLossPercent = totalInvested > 0 ? (totalGainLoss / totalInvested) * 100 : 0;

  sendResponse(res, 200, {
    portfolioId,
    ownerUsername: portfolio.ownerUsername || null,
    cashBalance: portfolio.cashBalance ?? 0,
    summary: {
      totalInvested: Math.round(totalInvested * 100) / 100,
      totalCurrentValue: Math.round(totalCurrentValue * 100) / 100,
      totalGainLoss: Math.round(totalGainLoss * 100) / 100,
      totalGainLossPercent: Math.round(totalGainLossPercent * 100) / 100,
    },
    holdings: holdingPerformance,
    fetchedAt: new Date().toISOString(),
  }, version);
}

/**
 * POST /graphql
 * GraphQL endpoint handler
 * Abdul's GraphQL implementation
 */
async function handleGraphQL(req, res, body) {
  const { query, variables, operationName } = body;

  if (!query) {
    return sendError(res, 400, 'Query is required');
  }

  try {
    const { graphql } = require('graphql');
    const result = await graphql({
      schema,
      source: query,
      variableValues: variables,
      operationName,
      contextValue: { user: req.user },
    });

    if (result.errors) {
      const hasForbidden = result.errors.some(
        e => e.originalError?.statusCode === 403 || e.message?.includes('FORBIDDEN')
      );
      const hasUnauthorized = result.errors.some(
        e => e.originalError?.statusCode === 401 || e.message?.includes('UNAUTHORIZED')
      );
      const status = hasForbidden ? 403 : hasUnauthorized ? 401 : 400;
      return sendResponse(res, status, result);
    }

    sendResponse(res, 200, result);
  } catch (err) {
    console.error('GraphQL error:', err.message);
    sendError(res, 500, 'GraphQL execution error');
  }
}

/**
 * GET /v2/market/ticker
 */
async function handleMarketTicker(req, res) {
  const ticker = await fetchCoinGeckoTicker();
  sendResponse(res, 200, ticker);
}

/**
 * GET /v2/market/ohlc?symbol=BTC&interval=1m (or days=7)
 */
async function handleMarketOHLC(req, res, query) {
  const symbol = (query.symbol || 'BTC').toUpperCase();
  const intervalOrDays = query.interval || query.days || '7';
  const ohlc = await fetchMarketOHLC(symbol, intervalOrDays);
  sendResponse(res, 200, ohlc);
}

// ==================== WALLET (WD) & ADMIN CONSOLE ENDPOINTS ====================

/**
 * POST /v2/wallet/withdraw
 * User withdraws USD cash balance to external bank/e-wallet
 */
async function handleWithdraw(req, res, body) {
  const amount = Number(body.amountUsd);
  const destination = (body.destination || '').trim();
  const notes = (body.notes || '').trim();

  if (isNaN(amount) || amount <= 0) {
    return sendError(res, 400, 'Nominal penarikan (amountUsd) harus lebih dari 0');
  }
  if (!destination) {
    return sendError(res, 400, 'Tujuan penarikan (bank/e-wallet/alamat) wajib diisi');
  }

  const portfolios = readDB(portfolioPath);
  const portfolio = body.portfolioId
    ? portfolios.find(p => p.id === Number(body.portfolioId))
    : portfolios.find(p => p.ownerUsername === req.user.username);

  if (!portfolio) {
    return sendError(res, 404, 'Portfolio tidak ditemukan');
  }
  if (!canAccessPortfolio(req.user, portfolio)) {
    return sendError(res, 403, 'Forbidden: hanya dapat menarik saldo dari portfolio sendiri');
  }
  if ((portfolio.cashBalance || 0) < amount) {
    return sendError(res, 400, `Saldo USD tidak mencukupi (tersedia: $${(portfolio.cashBalance || 0).toFixed(2)})`);
  }

  portfolio.cashBalance = Math.round(((portfolio.cashBalance || 0) - amount) * 100) / 100;
  portfolio.updatedAt = new Date().toISOString();
  writeDB(portfolioPath, portfolios);

  const logs = readDB(walletLogPath);
  const logEntry = {
    id: getNextId(logs),
    portfolioId: portfolio.id,
    username: portfolio.ownerUsername || req.user.username,
    type: 'withdraw',
    amountUsd: amount,
    destination,
    notes: notes || 'Penarikan dana (Withdraw)',
    executedBy: req.user.username,
    createdAt: new Date().toISOString(),
  };
  logs.push(logEntry);
  writeDB(walletLogPath, logs);

  sendResponse(res, 201, {
    message: 'Withdraw berhasil diproses',
    cashBalance: portfolio.cashBalance,
    log: logEntry,
  });
}

/**
 * GET /v2/wallet/logs
 */
function handleGetWalletLogs(req, res, query) {
  const logs = readDB(walletLogPath);
  if (req.user.role === 'admin') {
    const filtered = query.portfolioId
      ? logs.filter(l => l.portfolioId === Number(query.portfolioId))
      : logs;
    return sendResponse(res, 200, filtered);
  }
  const ownPortfolios = readDB(portfolioPath)
    .filter(p => p.ownerUsername === req.user.username)
    .map(p => p.id);
  return sendResponse(res, 200, logs.filter(l => ownPortfolios.includes(l.portfolioId)));
}

/**
 * GET /v2/admin/users
 * List all user accounts with portfolio & holding summary (admin only)
 */
function handleAdminGetUsers(req, res) {
  const users = ensureUsersSeeded();
  const portfolios = readDB(portfolioPath);
  const holdings = readDB(holdingPath);

  const result = users.map(u => {
    const pf = portfolios.find(p => p.ownerUsername === u.username) || null;
    const pfHoldings = pf ? holdings.filter(h => h.portfolioId === pf.id) : [];
    return {
      id: u.id,
      username: u.username,
      displayName: u.displayName || u.username,
      role: u.role,
      status: u.status || 'active',
      createdAt: u.createdAt,
      portfolioId: pf ? pf.id : null,
      portfolioName: pf ? pf.name : null,
      cashBalance: pf ? (pf.cashBalance ?? 0) : 0,
      holdingsCount: pfHoldings.length,
      holdings: pfHoldings,
    };
  });
  sendResponse(res, 200, result);
}

/**
 * POST /v2/admin/users
 * Admin creates a new trader user account + personal portfolio
 */
async function handleAdminCreateUser(req, res, body) {
  const username = (body.username || '').trim().toLowerCase();
  const password = body.password || '';
  const displayName = (body.displayName || username).trim();
  const initialBalance = Number(body.initialBalance) || 0;

  if (!username || !password || username.length < 3 || password.length < 4) {
    return sendError(res, 400, 'Username (min 3 karakter) dan password (min 4 karakter) wajib diisi');
  }
  if (!/^[a-z0-9_]+$/.test(username)) {
    return sendError(res, 400, 'Username hanya boleh huruf kecil, angka, dan underscore');
  }

  const users = ensureUsersSeeded();
  if (users.find(u => u.username === username)) {
    return sendError(res, 400, 'Username sudah digunakan');
  }

  const newUser = {
    id: getNextId(users),
    username,
    displayName,
    passwordHash: hashPassword(password),
    role: 'user',
    status: 'active',
    createdAt: new Date().toISOString(),
  };
  users.push(newUser);
  writeDB(userPath, users);

  const pf = ensureUserPortfolio(username, displayName, initialBalance);
  if (initialBalance > 0) {
    const logs = readDB(walletLogPath);
    logs.push({
      id: getNextId(logs),
      portfolioId: pf.id,
      username,
      type: 'topup',
      amountUsd: initialBalance,
      destination: 'Alokasi Saldo Awal Admin',
      notes: 'Dibuat melalui Admin Console',
      executedBy: req.user.username,
      createdAt: new Date().toISOString(),
    });
    writeDB(walletLogPath, logs);
  }

  sendResponse(res, 201, {
    id: newUser.id,
    username: newUser.username,
    displayName: newUser.displayName,
    role: newUser.role,
    status: newUser.status,
    portfolioId: pf.id,
    cashBalance: pf.cashBalance,
  });
}

/**
 * PUT /v2/admin/users/:username/status
 * Admin freezes or unfreezes a user account
 */
async function handleAdminUpdateUserStatus(req, res, targetUsername, body) {
  const status = (body.status || '').toLowerCase();
  if (!['active', 'frozen'].includes(status)) {
    return sendError(res, 400, 'Status harus "active" atau "frozen"');
  }

  const users = ensureUsersSeeded();
  const user = users.find(u => u.username === targetUsername);
  if (!user) {
    return sendError(res, 404, 'User tidak ditemukan');
  }
  if (user.role === 'admin') {
    return sendError(res, 400, 'Akun admin tidak dapat dibekukan');
  }

  user.status = status;
  user.updatedAt = new Date().toISOString();
  writeDB(userPath, users);

  sendResponse(res, 200, {
    username: user.username,
    status: user.status,
    message: status === 'frozen' ? `Akun ${user.username} berhasil dibekukan` : `Akun ${user.username} diaktifkan kembali`,
  });
}

/**
 * POST /v2/admin/topup
 * Admin tops up USD cash balance into a user's portfolio
 */
async function handleAdminTopUp(req, res, body) {
  const portfolioId = Number(body.portfolioId);
  const amountUsd = Number(body.amountUsd);
  const notes = (body.notes || '').trim();

  if (!portfolioId || isNaN(amountUsd) || amountUsd <= 0) {
    return sendError(res, 400, 'portfolioId dan amountUsd (> 0) wajib diisi');
  }

  const portfolios = readDB(portfolioPath);
  const pf = portfolios.find(p => p.id === portfolioId);
  if (!pf) {
    return sendError(res, 404, 'Portfolio tidak ditemukan');
  }

  pf.cashBalance = Math.round(((pf.cashBalance || 0) + amountUsd) * 100) / 100;
  pf.updatedAt = new Date().toISOString();
  writeDB(portfolioPath, portfolios);

  const logs = readDB(walletLogPath);
  const logEntry = {
    id: getNextId(logs),
    portfolioId: pf.id,
    username: pf.ownerUsername || 'unknown',
    type: 'topup',
    amountUsd,
    destination: 'Top-Up Admin',
    notes: notes || 'Penambahan saldo USD oleh Admin',
    executedBy: req.user.username,
    createdAt: new Date().toISOString(),
  };
  logs.push(logEntry);
  writeDB(walletLogPath, logs);

  sendResponse(res, 200, {
    message: `Top-up $${amountUsd.toFixed(2)} berhasil ke portfolio #${pf.id}`,
    portfolioId: pf.id,
    cashBalance: pf.cashBalance,
    log: logEntry,
  });
}

/**
 * POST /v2/admin/grant-asset
 * Admin adds crypto asset directly to a user's portfolio
 */
async function handleAdminGrantAsset(req, res, body) {
  const portfolioId = Number(body.portfolioId);
  const symbol = (body.symbol || '').trim().toUpperCase();
  const quantity = Number(body.quantity);
  const purchasePrice = body.purchasePrice !== undefined ? Number(body.purchasePrice) : (FALLBACK_PRICES[symbol] || 0);

  if (!portfolioId || !symbol || isNaN(quantity) || quantity <= 0) {
    return sendError(res, 400, 'portfolioId, symbol, dan quantity (> 0) wajib diisi');
  }

  const portfolios = readDB(portfolioPath);
  const pf = portfolios.find(p => p.id === portfolioId);
  if (!pf) {
    return sendError(res, 404, 'Portfolio tidak ditemukan');
  }

  const holdings = readDB(holdingPath);
  let holding = holdings.find(h => h.portfolioId === portfolioId && h.symbol.toUpperCase() === symbol);
  if (holding) {
    const prevVal = holding.quantity * (holding.purchasePrice || 0);
    const newQty = Number((holding.quantity + quantity).toFixed(8));
    holding.purchasePrice = newQty > 0 ? Math.round(((prevVal + quantity * purchasePrice) / newQty) * 100) / 100 : purchasePrice;
    holding.quantity = newQty;
    holding.updatedAt = new Date().toISOString();
  } else {
    holding = {
      id: getNextId(holdings),
      portfolioId,
      symbol,
      quantity,
      purchasePrice,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    holdings.push(holding);
  }
  writeDB(holdingPath, holdings);

  const logs = readDB(walletLogPath);
  logs.push({
    id: getNextId(logs),
    portfolioId,
    username: pf.ownerUsername || 'unknown',
    type: 'grant_asset',
    amountUsd: Math.round(quantity * purchasePrice * 100) / 100,
    destination: `${quantity} ${symbol}`,
    notes: body.notes || `Penambahan aset ${symbol} oleh Admin`,
    executedBy: req.user.username,
    createdAt: new Date().toISOString(),
  });
  writeDB(walletLogPath, logs);

  sendResponse(res, 201, {
    message: `Berhasil menambahkan ${quantity} ${symbol} ke portfolio #${portfolioId}`,
    holding,
  });
}

/**
 * Serve Web Dashboard HTML (index.html)
 */
function serveWebUI(res) {
  const htmlPath = path.join(__dirname, 'index.html');
  if (!fs.existsSync(htmlPath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('index.html not found');
  }
  const html = fs.readFileSync(htmlPath, 'utf8');
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(html);
}

/**
 * GET /portfolio-weather
 * Get weather data from Open-Meteo API
 * Lino's Weather API integration for PB2 Phase 2
 * Purpose: Correlate portfolio performance with weather conditions
 */
async function handlePortfolioWeather(req, res, query) {
  try {
    // Parse latitude and longitude from query params
    const lat = query.lat || '-0.9'; // Palu default
    const lon = query.lon || '119.8'; // Palu default
    const days = query.days || 7; // Default 7 days forecast

    // Validate coordinates
    if (isNaN(lat) || isNaN(lon)) {
      return sendError(res, 400, 'Invalid latitude or longitude');
    }

    // Call Open-Meteo API (free, no API key needed)
    // Current weather + forecast
    const url_current = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,weather_code,precipitation_sum&timezone=auto&forecast_days=${Math.min(days, 16)}`;

    const response = await fetch(url_current, { method: 'GET' });

    if (!response.ok) {
      throw new Error(`Open-Meteo API error: ${response.status}`);
    }

    const data = await response.json();

    // Transform data into useful format for portfolio tracking
    const weatherData = {
      location: {
        latitude: data.latitude,
        longitude: data.longitude,
        timezone: data.timezone,
      },
      current: {
        temperature: data.current?.temperature_2m || null,
        humidity: data.current?.relative_humidity_2m || null,
        weatherCode: data.current?.weather_code || null,
        windSpeed: data.current?.wind_speed_10m || null,
        time: data.current?.time || new Date().toISOString(),
      },
      forecast: data.daily ? data.daily.time.map((day, idx) => ({
        date: day,
        maxTemp: data.daily.temperature_2m_max[idx],
        minTemp: data.daily.temperature_2m_min[idx],
        weatherCode: data.daily.weather_code[idx],
        precipitation: data.daily.precipitation_sum[idx],
      })) : [],
      fetchedAt: new Date().toISOString(),
      note: 'Weather data sourced from Open-Meteo (free weather API). No portfolio data affected.',
    };

    sendResponse(res, 200, weatherData);
  } catch (err) {
    console.error('Weather API error:', err.message);
    // Fail-safe: return cached/default data instead of error
    sendResponse(res, 200, {
      error: 'Weather API temporarily unavailable',
      cached: true,
      default: {
        location: {
          latitude: query.lat || '-0.9',
          longitude: query.lon || '119.8',
          timezone: 'Asia/Jakarta',
        },
        current: {
          temperature: 29,
          humidity: 75,
          weatherCode: 61,
          windSpeed: 15,
          time: new Date().toISOString(),
        },
        note: 'Default weather data. Live API unavailable.',
      },
      fetchedAt: new Date().toISOString(),
    });
  }
}

// ==================== API VERSIONING ====================
// Lino's versioning middleware for PB2 Phase 3

/**
 * Convert camelCase to snake_case
 * Used for /v1 responses
 */
function camelToSnakeCase(obj) {
  if (Array.isArray(obj)) {
    return obj.map(item => camelToSnakeCase(item));
  }
  
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  return Object.keys(obj).reduce((acc, key) => {
    const snakeKey = key.replace(/[A-Z]/g, letter => `_${letter.toLowerCase()}`);
    acc[snakeKey] = camelToSnakeCase(obj[key]);
    return acc;
  }, {});
}

/**
 * Detect API version from pathname
 * Returns { version: '1' | '2', basePath: '/portfolios' | '/holdings' | etc }
 */
function detectVersion(pathname) {
  const v1Match = pathname.match(/^\/v1(.*)$/);
  if (v1Match) {
    return { version: '1', basePath: v1Match[1] };
  }

  const v2Match = pathname.match(/^\/v2(.*)$/);
  if (v2Match) {
    return { version: '2', basePath: v2Match[1] };
  }

  // Default to v2 if no version specified
  return { version: '2', basePath: pathname };
}

/**
 * Transform response based on API version
 * v1: snake_case + Sunset header
 * v2: camelCase (normal)
 */
function transformResponse(data, version) {
  if (version === '1') {
    return camelToSnakeCase(data);
  }
  return data;
}

// ==================== ROUTE PARSER ====================

function parseRoute(pathname, method) {
  // Static Web UI routes
  if ((pathname === '/' || pathname === '/index.html' || pathname === '/dashboard.html') && method === 'GET') {
    return { route: 'webUI', params: {} };
  }

  // Detect API version from pathname
  const versionInfo = detectVersion(pathname);
  const basePath = versionInfo.basePath;
  const version = versionInfo.version;

  // Login & Register endpoints (no Bearer token yet, API Key still required)
  if ((basePath === '/login' || basePath === '/v2/login') && method === 'POST') {
    return { route: 'login', params: { version } };
  }
  if ((basePath === '/register' || basePath === '/v2/register') && method === 'POST') {
    return { route: 'register', params: { version } };
  }

  // For v1: Only allow GET requests
  if (version === '1' && method !== 'GET') {
    return { route: 'methodNotAllowed', params: {} };
  }

  // Admin Console endpoints
  if (basePath === '/admin/users' && method === 'GET') {
    return { route: 'adminGetUsers', params: { version } };
  }
  if (basePath === '/admin/users' && method === 'POST') {
    return { route: 'adminCreateUser', params: { version } };
  }
  const adminStatusMatch = basePath.match(/^\/admin\/users\/([a-zA-Z0-9_]+)\/status$/);
  if (adminStatusMatch && (method === 'PUT' || method === 'PATCH')) {
    return { route: 'adminUpdateUserStatus', params: { username: adminStatusMatch[1], version } };
  }
  if (basePath === '/admin/topup' && method === 'POST') {
    return { route: 'adminTopUp', params: { version } };
  }
  if (basePath === '/admin/grant-asset' && method === 'POST') {
    return { route: 'adminGrantAsset', params: { version } };
  }

  // Wallet (Withdraw & Logs) + Smart Trade
  if (basePath === '/wallet/withdraw' && method === 'POST') {
    return { route: 'walletWithdraw', params: { version } };
  }
  if (basePath === '/wallet/logs' && method === 'GET') {
    return { route: 'walletLogs', params: { version } };
  }
  if (basePath === '/trade' && method === 'POST') {
    return { route: 'smartTrade', params: { version } };
  }

  // Market Ticker & OHLC Candlestick endpoints
  if (basePath === '/market/ticker' && method === 'GET') {
    return { route: 'marketTicker', params: { version } };
  }
  if (basePath === '/market/ohlc' && method === 'GET') {
    return { route: 'marketOHLC', params: { version } };
  }

  // GraphQL endpoint (v2 only - no versioning for GraphQL)
  if (basePath === '/graphql' && (method === 'POST' || method === 'GET')) {
    return { route: 'graphql', params: { version } };
  }

  // Weather endpoint (v2 only)
  if (basePath === '/portfolio-weather' && method === 'GET') {
    return { route: 'portfolioWeather', params: { version } };
  }

  // POST /portfolios
  if (basePath === '/portfolios' && method === 'POST') {
    return { route: 'createPortfolio', params: { version } };
  }

  // GET /portfolios
  if (basePath === '/portfolios' && method === 'GET') {
    return { route: 'getPortfolios', params: { version } };
  }

  // GET /portfolios/:id
  const portfolioMatch = basePath.match(/^\/portfolios\/(\d+)$/);
  if (portfolioMatch && method === 'GET') {
    return {
      route: 'getPortfolioById',
      params: { portfolioId: parseInt(portfolioMatch[1]), version },
    };
  }

  // DELETE /portfolios/:id
  if (portfolioMatch && method === 'DELETE') {
    return {
      route: 'deletePortfolio',
      params: { portfolioId: parseInt(portfolioMatch[1]), version },
    };
  }

  // GET /portfolios/:id/holdings
  const holdingsMatch = basePath.match(/^\/portfolios\/(\d+)\/holdings$/);
  if (holdingsMatch && method === 'GET') {
    return {
      route: 'getHoldings',
      params: { portfolioId: parseInt(holdingsMatch[1]), version },
    };
  }

  // GET /portfolios/:id/value
  const valueMatch = basePath.match(/^\/portfolios\/(\d+)\/value$/);
  if (valueMatch && method === 'GET') {
    return {
      route: 'getPortfolioValue',
      params: { portfolioId: parseInt(valueMatch[1]), version },
    };
  }

  // GET /portfolios/:id/performance
  const performanceMatch = basePath.match(/^\/portfolios\/(\d+)\/performance$/);
  if (performanceMatch && method === 'GET') {
    return {
      route: 'getPerformance',
      params: { portfolioId: parseInt(performanceMatch[1]), version },
    };
  }

  // POST /holdings
  if (basePath === '/holdings' && method === 'POST') {
    return { route: 'createHolding', params: { version } };
  }

  // PUT /holdings/:id
  const holdingUpdateMatch = basePath.match(/^\/holdings\/(\d+)$/);
  if (holdingUpdateMatch && method === 'PUT') {
    return {
      route: 'updateHolding',
      params: { holdingId: parseInt(holdingUpdateMatch[1]), version },
    };
  }

  // DELETE /holdings/:id
  if (holdingUpdateMatch && method === 'DELETE') {
    return {
      route: 'deleteHolding',
      params: { holdingId: parseInt(holdingUpdateMatch[1]), version },
    };
  }

  // POST /transactions
  if (basePath === '/transactions' && method === 'POST') {
    return { route: 'createTransaction', params: { version } };
  }

  // GET /holdings/:id/transactions
  const holdingTransMatch = basePath.match(/^\/holdings\/(\d+)\/transactions$/);
  if (holdingTransMatch && method === 'GET') {
    return {
      route: 'getTransactions',
      params: { holdingId: parseInt(holdingTransMatch[1]), version },
    };
  }

  // GET /holdings/:id/current-price
  const priceMatch = basePath.match(/^\/holdings\/(\d+)\/current-price$/);
  if (priceMatch && method === 'GET') {
    return {
      route: 'getCurrentPrice',
      params: { holdingId: parseInt(priceMatch[1]), version },
    };
  }

  return null;
}

// ==================== HTTP SERVER ====================

const PORT = Number(process.env.PORT) || 7777;

const server = http.createServer(async (req, res) => {
  // CORS headers - allow all origins
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key');
  res.setHeader('Access-Control-Allow-Credentials', 'true');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // Parse URL using WHATWG URL API
  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;
  const queryParams = Object.fromEntries(parsedUrl.searchParams.entries());

  // Log request
  console.log(`[${new Date().toISOString()}] ${req.method} ${pathname}`);

  try {
    // Parse route
    const routeInfo = parseRoute(pathname, req.method);
    if (!routeInfo) {
      return sendError(res, 404, 'Endpoint not found');
    }

    const { route, params } = routeInfo;

    // Serve Web UI directly without API key / JWT barrier
    if (route === 'webUI') {
      return serveWebUI(res);
    }

    // Layer 1 Security: API Key check for all API endpoints
    const apiKey = req.headers['x-api-key'];
    if (apiKey !== API_KEY) {
      return sendError(res, 401, 'Invalid or missing X-API-Key header', params.version || '2');
    }

    // Parse body for POST/PUT
    let body = {};
    if (req.method === 'POST' || req.method === 'PUT') {
      body = await parseBody(req);
    }

    // Login & Register do not require Bearer token yet
    if (route === 'login') {
      return await handleLogin(req, res, body);
    }
    if (route === 'register') {
      return await handleRegister(req, res, body);
    }

    if (route === 'methodNotAllowed') {
      return sendError(res, 405, 'Method not allowed. POST, PUT, DELETE are only available on /v2', '1');
    }

    // Layer 2 Security: JWT Bearer Token verification + live frozen account check
    const authHeader = req.headers['authorization'] || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const decodedUser = token ? verifyToken(token) : null;
    if (!decodedUser) {
      return sendError(res, 401, 'Unauthorized: valid Bearer token required', params.version || '2');
    }
    const dbUsers = ensureUsersSeeded();
    const activeUserRecord = dbUsers.find(u => u.username === decodedUser.username);
    if (!activeUserRecord) {
      return sendError(res, 401, 'Unauthorized: user account not found', params.version || '2');
    }
    if (activeUserRecord.status === 'frozen') {
      return sendError(res, 403, 'Forbidden: akun Anda sedang dibekukan oleh Admin', params.version || '2');
    }
    req.user = decodedUser;

    // Layer 3 Security: Role-based access control (admin vs user)
    const adminOnlyRoutes = [
      'createPortfolio',
      'deletePortfolio',
      'adminGetUsers',
      'adminCreateUser',
      'adminUpdateUserStatus',
      'adminTopUp',
      'adminGrantAsset',
    ];
    if (adminOnlyRoutes.includes(route) && req.user.role !== 'admin') {
      return sendError(res, 403, 'Forbidden: admin role required for this operation', params.version || '2');
    }

    // Route handlers
    switch (route) {
      case 'adminGetUsers':
        return handleAdminGetUsers(req, res);
      case 'adminCreateUser':
        return await handleAdminCreateUser(req, res, body);
      case 'adminUpdateUserStatus':
        return await handleAdminUpdateUserStatus(req, res, params.username, body);
      case 'adminTopUp':
        return await handleAdminTopUp(req, res, body);
      case 'adminGrantAsset':
        return await handleAdminGrantAsset(req, res, body);
      case 'walletWithdraw':
        return await handleWithdraw(req, res, body);
      case 'walletLogs':
        return handleGetWalletLogs(req, res, queryParams);
      case 'smartTrade':
        return await handleSmartTrade(req, res, body);
      case 'marketTicker':
        return await handleMarketTicker(req, res);
      case 'marketOHLC':
        return await handleMarketOHLC(req, res, queryParams);
      case 'graphql':
        return await handleGraphQL(req, res, body, params.version);
      case 'portfolioWeather':
        return await handlePortfolioWeather(req, res, queryParams, params.version);
      case 'createPortfolio':
        return await handleCreatePortfolio(req, res, body, params.version);
      case 'getPortfolios':
        return handleGetPortfolios(req, res, params.version);
      case 'getPortfolioById':
        return handleGetPortfolioById(req, res, params.portfolioId, params.version);
      case 'deletePortfolio':
        return handleDeletePortfolio(req, res, params.portfolioId, params.version);
      case 'getHoldings':
        return handleGetHoldings(req, res, params.portfolioId, params.version);
      case 'createHolding':
        return await handleCreateHolding(req, res, body, params.version);
      case 'updateHolding':
        return await handleUpdateHolding(req, res, params.holdingId, body, params.version);
      case 'deleteHolding':
        return handleDeleteHolding(req, res, params.holdingId, params.version);
      case 'createTransaction':
        return await handleCreateTransaction(req, res, body, params.version);
      case 'getTransactions':
        return handleGetTransactions(req, res, params.holdingId, params.version);
      case 'getCurrentPrice':
        return await handleGetCurrentPrice(req, res, params.holdingId, params.version);
      case 'getPortfolioValue':
        return await handleGetPortfolioValue(req, res, params.portfolioId, params.version);
      case 'getPerformance':
        return await handleGetPerformance(req, res, params.portfolioId, params.version);
      default:
        return sendError(res, 404, 'Endpoint not found');
    }
  } catch (err) {
    console.error('Request error:', err.message);
    sendError(res, 500, 'Internal server error');
  }
});

server.listen(PORT, () => {
  console.log('Kelompok 7 — Linolian (F5512520060) | Abdul Aziz (F5512520065) | Abdullah Hanif (F5512520055) | Ryan Prasetya (F5512520053) | Yusuf Satrio Yudho (F5512520070)');
  console.log(`\n✓ Cryptocurrency Portfolio Tracker API + Web UI`);
  console.log(`✓ Web Dashboard & API running on http://localhost:${PORT}`);
  console.log(`✓ Press Ctrl+C to stop\n`);
});
