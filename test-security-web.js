// Kelompok 7 — Rekayasa API (F09252013) | Universitas Tadulako
// Linolian (F5512520060) | Abdul Aziz (F5512520065) | Abdullah Hanif (F5512520055)
// Ryan Prasetya (F5512520053) | Yusuf Satrio Yudho (F5512520070)

const http = require('http');
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const API_KEY = process.env.API_KEY || 'crypto-portfolio-api-key-2026';
const PORT = Number(process.env.PORT) || 7777;

function request(method, path, body = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const reqHeaders = { ...headers };
    if (payload) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }

    const req = http.request({
      hostname: 'localhost',
      port: PORT,
      path,
      method,
      headers: reqHeaders,
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        let parsed = data;
        try { parsed = JSON.parse(data); } catch {}
        resolve({ status: res.statusCode, headers: res.headers, data: parsed });
      });
    });

    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log('\n=== Security, Role (Admin vs User), Web UI & OHLC Tests ===\n');
  let passed = 0;

  try {
    // 1. Web UI served on /
    const uiRes = await request('GET', '/');
    assert.strictEqual(uiRes.status, 200);
    assert.ok(typeof uiRes.data === 'string' && uiRes.data.includes('CryptoVault PB2'));
    console.log('✓ Test 1 PASSED - Web UI served on http://localhost:7777/');
    passed++;

    // 2. Missing X-API-Key -> 401
    const noKeyRes = await request('GET', '/v2/portfolios');
    assert.strictEqual(noKeyRes.status, 401);
    console.log('✓ Test 2 PASSED - Missing X-API-Key returns 401');
    passed++;

    // 3. Missing Bearer Token -> 401
    const noTokenRes = await request('GET', '/v2/portfolios', null, { 'X-API-Key': API_KEY });
    assert.strictEqual(noTokenRes.status, 401);
    console.log('✓ Test 3 PASSED - Missing Bearer token returns 401');
    passed++;

    // 4. Login as admin & user
    const adminLogin = await request('POST', '/v2/login', { username: 'admin', password: 'admin123' }, { 'X-API-Key': API_KEY });
    assert.strictEqual(adminLogin.status, 200);
    assert.strictEqual(adminLogin.data.role, 'admin');
    const adminToken = adminLogin.data.token;

    const userLogin = await request('POST', '/v2/login', { username: 'user', password: 'user123' }, { 'X-API-Key': API_KEY });
    assert.strictEqual(userLogin.status, 200);
    assert.strictEqual(userLogin.data.role, 'user');
    const userToken = userLogin.data.token;
    console.log('✓ Test 4 PASSED - Login admin & user with scrypt + JWT works');
    passed++;

    // 5. User blocked from creating portfolio via REST (403)
    const userPfRest = await request('POST', '/v2/portfolios', { name: 'Blocked' }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(userPfRest.status, 403);
    console.log('✓ Test 5 PASSED - User blocked from REST createPortfolio (403)');
    passed++;

    // 6. User blocked from creating portfolio via GraphQL (403)
    const userPfGql = await request('POST', '/graphql', {
      query: 'mutation { createPortfolio(name: "Blocked GQL") { id } }',
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(userPfGql.status, 403);
    console.log('✓ Test 6 PASSED - User blocked from GraphQL createPortfolio (403)');
    passed++;

    // 7. User CAN create holding and buy/sell transactions
    const portfoliosRes = await request('GET', '/v2/portfolios', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(portfoliosRes.status, 200);
    const portfolioId = portfoliosRes.data[0].id;

    const holdRes = await request('POST', '/v2/holdings', {
      portfolioId,
      symbol: 'ETH',
      quantity: 2,
      purchasePrice: 3000,
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(holdRes.status, 201);
    const holdingId = holdRes.data.id;

    const buyRes = await request('POST', '/v2/transactions', {
      holdingId,
      type: 'buy',
      quantity: 1,
      price: 3000,
      notes: 'User buy test',
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(buyRes.status, 201);
    assert.strictEqual(buyRes.data.updatedHolding.quantity, 3);

    const sellRes = await request('POST', '/v2/transactions', {
      holdingId,
      type: 'sell',
      quantity: 1,
      price: 3000,
      notes: 'User sell test',
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(sellRes.status, 201);
    assert.strictEqual(sellRes.data.updatedHolding.quantity, 2);

    // Clean up test holding
    await request('DELETE', `/v2/holdings/${holdingId}`, null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    console.log('✓ Test 7 PASSED - User can manage holdings & execute BUY/SELL');
    passed++;

    // 8. Market Ticker & OHLC Candlestick endpoint (1m intraday & 7d)
    const tickerRes = await request('GET', '/v2/market/ticker', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${adminToken}`,
    });
    assert.strictEqual(tickerRes.status, 200);
    assert.ok(Array.isArray(tickerRes.data.coins) && tickerRes.data.coins.length > 0);

    const ohlcRes = await request('GET', '/v2/market/ohlc?symbol=BTC&interval=1m', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${adminToken}`,
    });
    assert.strictEqual(ohlcRes.status, 200);
    assert.ok(Array.isArray(ohlcRes.data.candles) && ohlcRes.data.candles.length > 0);
    console.log('✓ Test 8 PASSED - Market ticker & OHLC 1m candlestick endpoints work');
    passed++;

    // 9. 1-User-1-Portfolio Isolation: user blocked (403) from Budi's portfolio #2 & transactions
    const otherPfRes = await request('GET', '/v2/portfolios/2', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(otherPfRes.status, 403);

    const otherTxRes = await request('GET', '/v2/holdings/3/transactions', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(otherTxRes.status, 403);
    console.log('✓ Test 9 PASSED - User isolated from other user portfolio & transactions (403)');
    passed++;

    // 10. Public Registration (/v2/register) auto-creates 1 personal portfolio + $5,000
    const tempUsername = `qa_trader_${Date.now()}`;
    const regRes = await request('POST', '/v2/register', {
      displayName: 'QA Temp Trader',
      username: tempUsername,
      password: 'password123',
    }, { 'X-API-Key': API_KEY });
    assert.strictEqual(regRes.status, 201);
    assert.ok(regRes.data.token && regRes.data.portfolioId);
    const tempToken = regRes.data.token;
    const tempPfId = regRes.data.portfolioId;
    console.log('✓ Test 10 PASSED - Public registration provisions 1 user = 1 portfolio');
    passed++;

    // 11. Smart Trade (/v2/trade) + Withdraw (/v2/wallet/withdraw) + Wallet Logs (/v2/wallet/logs)
    const smartBuy = await request('POST', '/v2/trade', {
      portfolioId: tempPfId,
      symbol: 'ETH',
      type: 'buy',
      quantity: 0.5,
      price: 3000,
      notes: 'QA smart buy',
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${tempToken}`,
    });
    assert.strictEqual(smartBuy.status, 201);
    assert.strictEqual(smartBuy.data.cashBalance, 3500);

    const wdRes = await request('POST', '/v2/wallet/withdraw', {
      portfolioId: tempPfId,
      amountUsd: 500,
      destination: 'Bank BCA (123456)',
      notes: 'QA withdraw',
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${tempToken}`,
    });
    assert.strictEqual(wdRes.status, 201);
    assert.strictEqual(wdRes.data.cashBalance, 3000);

    const logsRes = await request('GET', '/v2/wallet/logs', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${tempToken}`,
    });
    assert.strictEqual(logsRes.status, 200);
    assert.ok(Array.isArray(logsRes.data) && logsRes.data.some(l => l.type === 'withdraw'));
    console.log('✓ Test 11 PASSED - Smart Trade, Withdraw (WD) & Wallet Logs work');
    passed++;

    // 12. Admin Console (Top-Up, Grant Asset, Freeze -> 403, Unfreeze -> 200, User blocked -> 403)
    const userBlockedAdmin = await request('GET', '/v2/admin/users', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${userToken}`,
    });
    assert.strictEqual(userBlockedAdmin.status, 403);

    const topUpRes = await request('POST', '/v2/admin/topup', {
      portfolioId: tempPfId,
      amountUsd: 1000,
      notes: 'QA topup',
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${adminToken}`,
    });
    assert.strictEqual(topUpRes.status, 200);
    assert.strictEqual(topUpRes.data.cashBalance, 4000);

    const freezeRes = await request('PUT', `/v2/admin/users/${tempUsername}/status`, {
      status: 'frozen',
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${adminToken}`,
    });
    assert.strictEqual(freezeRes.status, 200);

    const frozenAccess = await request('GET', '/v2/portfolios', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${tempToken}`,
    });
    assert.strictEqual(frozenAccess.status, 403);

    const unfreezeRes = await request('PUT', `/v2/admin/users/${tempUsername}/status`, {
      status: 'active',
    }, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${adminToken}`,
    });
    assert.strictEqual(unfreezeRes.status, 200);

    const unfrozenAccess = await request('GET', '/v2/portfolios', null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${tempToken}`,
    });
    assert.strictEqual(unfrozenAccess.status, 200);

    // Cleanup temporary test portfolio, user, and wallet logs
    await request('DELETE', `/v2/portfolios/${tempPfId}`, null, {
      'X-API-Key': API_KEY,
      'Authorization': `Bearer ${adminToken}`,
    });
    const usersFile = path.join(__dirname, 'data', 'users.json');
    if (fs.existsSync(usersFile)) {
      const usersList = JSON.parse(fs.readFileSync(usersFile, 'utf8'));
      fs.writeFileSync(usersFile, JSON.stringify(usersList.filter(u => u.username !== tempUsername), null, 2));
    }
    const walletLogFile = path.join(__dirname, 'data', 'wallet-logs.json');
    if (fs.existsSync(walletLogFile)) {
      const logsList = JSON.parse(fs.readFileSync(walletLogFile, 'utf8'));
      fs.writeFileSync(walletLogFile, JSON.stringify(logsList.filter(l => l.username !== tempUsername), null, 2));
    }

    console.log('✓ Test 12 PASSED - Admin Console (Top-Up, Freeze 403, Unfreeze) works');
    passed++;

    console.log(`\n=== All ${passed}/12 Security, Web UI & Market Tests Passed ===\n`);
    process.exit(0);
  } catch (err) {
    console.error('✗ Test failed:', err.message);
    process.exit(1);
  }
}

setTimeout(runTests, 1000);
