// Kelompok 7 — Rekayasa API (F09252013) | Universitas Tadulako
// Linolian (F5512520060) | Abdul Aziz (F5512520065) | Abdullah Hanif (F5512520055)
// Ryan Prasetya (F5512520053) | Yusuf Satrio Yudho (F5512520070)

/**
 * ╔══════════════════════════════════════════════════════════════════════════════╗
 * ║  CRYPTOCURRENCY PORTFOLIO TRACKER - CONSOLE CLIENT                          ║
 * ║  Kelompok 7 - Project Based 2 (API Key + JWT + RBAC + Public APIs)          ║
 * ║                                                                              ║
 * ║  Interactive Terminal Client for Live Demo                                  ║
 * ║  Calls REST /v2 API Endpoints via HTTP with X-API-Key & Bearer Token        ║
 * ║  Real-time CoinGecko & Open-Meteo Weather Integration                       ║
 * ╚══════════════════════════════════════════════════════════════════════════════╝
 */

const http = require('http');
const readline = require('readline');

const API_BASE = 'http://localhost:7777';
const API_KEY = process.env.API_KEY || 'crypto-portfolio-api-key-2026';
let authToken = '';
let currentUser = null;

// ==================== HTTP CLIENT ====================

/**
 * Make HTTP request to API
 * Generic request function (used for all endpoints)
 */
function apiRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(API_BASE + path);
    const headers = {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    };
    if (authToken) {
      headers['Authorization'] = `Bearer ${authToken}`;
    }

    const options = {
      hostname: url.hostname,
      port: url.port || 80,
      path: url.pathname + url.search,
      method: method,
      headers,
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            data: data ? JSON.parse(data) : null,
          });
        } catch (err) {
          reject(err);
        }
      });
    });

    req.on('error', (err) => {
      reject(err);
    });

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

// ==================== CONSOLE UI ====================

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

/**
 * Prompt user for input
 */
function prompt(question) {
  return new Promise(resolve => {
    rl.question(question, resolve);
  });
}

/**
 * Print section header
 */
function printHeader(title) {
  console.log('\n' + '='.repeat(60));
  console.log(`  ${title}`);
  console.log('='.repeat(60));
}

/**
 * Print table of results
 */
function printTable(items, columns) {
  if (!items || items.length === 0) {
    console.log('(No data)');
    return;
  }

  // Print header
  const header = columns.map(col => col.label.padEnd(col.width)).join(' | ');
  console.log(header);
  console.log('-'.repeat(header.length));

  // Print rows
  items.forEach(item => {
    const row = columns
      .map(col => {
        const value = item[col.key];
        const str = String(value === undefined || value === null ? '-' : value);
        return str.padEnd(col.width);
      })
      .join(' | ');
    console.log(row);
  });
}

/**
 * Display main menu
 */
function showMainMenu() {
  printHeader('CRYPTOCURRENCY PORTFOLIO TRACKER (PB2)');
  if (currentUser) {
    console.log(`Logged in: ${currentUser.displayName || currentUser.username} (@${currentUser.username}) | Role: ${currentUser.role.toUpperCase()}`);
  }
  console.log('\n📊 MENU:');
  console.log('  1.  View Portfolios');
  console.log('  2.  Create Portfolio (Admin Only)');
  console.log('  3.  View Holdings (by Portfolio)');
  console.log('  4.  Add Holding');
  console.log('  5.  View Transactions');
  console.log('  6.  Add Transaction (by Holding ID)');
  console.log('  7.  View Portfolio Performance');
  console.log('  8.  View Portfolio Value');
  console.log('  9.  Smart Buy / Sell Coin (/v2/trade)');
  console.log('  10. Withdraw USD & Wallet Logs');
  console.log('  11. Live Market Ticker & Palu Weather');
  console.log('  12. Admin Console (Users / Top-Up / Freeze)');
  console.log('  0.  Exit');
  console.log('');
}

// ==================== PORTFOLIO OPERATIONS ====================

/**
 * View all portfolios
 */
async function viewPortfolios() {
  try {
    printHeader('VIEW PORTFOLIOS');
    const result = await apiRequest('GET', '/v2/portfolios');

    if (result.status === 200 && result.data.length > 0) {
      printTable(result.data, [
        { key: 'id', label: 'ID', width: 4 },
        { key: 'ownerUsername', label: 'Owner', width: 10 },
        { key: 'name', label: 'Name', width: 22 },
        { key: 'cashBalance', label: 'Cash USD', width: 12 },
      ]);
    } else {
      console.log('No portfolios found.');
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

/**
 * Create new portfolio
 */
async function createPortfolio() {
  try {
    printHeader('CREATE PORTFOLIO');
    const name = await prompt('Portfolio name: ');
    const description = await prompt('Description (optional): ');

    const result = await apiRequest('POST', '/v2/portfolios', {
      name,
      description: description || '',
    });

    if (result.status === 201) {
      console.log(`✓ Portfolio created: ID ${result.data.id} - ${result.data.name}`);
    } else {
      console.log(`✗ Error (${result.status}):`, result.data.error);
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

// ==================== HOLDING OPERATIONS ====================

/**
 * View holdings in a portfolio
 */
async function viewHoldings() {
  try {
    // First get portfolios
    const portfolios = await apiRequest('GET', '/v2/portfolios');
    if (!portfolios.data || portfolios.data.length === 0) {
      console.log('\nNo portfolios available.');
      return;
    }

    printHeader('SELECT PORTFOLIO');
    printTable(portfolios.data, [
      { key: 'id', label: 'ID', width: 4 },
      { key: 'name', label: 'Name', width: 25 },
    ]);

    const portfolioId = await prompt('\nEnter portfolio ID: ');
    const result = await apiRequest('GET', `/v2/portfolios/${portfolioId}/holdings`);

    if (result.status === 200) {
      printHeader(`HOLDINGS IN PORTFOLIO ${portfolioId}`);
      if (result.data.length > 0) {
        printTable(result.data, [
          { key: 'id', label: 'ID', width: 4 },
          { key: 'symbol', label: 'Symbol', width: 8 },
          { key: 'quantity', label: 'Qty', width: 10 },
          { key: 'purchasePrice', label: 'Purchase $', width: 12 },
        ]);
      } else {
        console.log('No holdings in this portfolio.');
      }
    } else {
      console.log('✗ Error:', result.data.error);
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

/**
 * Add holding to portfolio
 */
async function addHolding() {
  try {
    // Get portfolios first
    const portfolios = await apiRequest('GET', '/v2/portfolios');
    if (!portfolios.data || portfolios.data.length === 0) {
      console.log('\nNo portfolios available. Create one first.');
      return;
    }

    printHeader('ADD HOLDING');
    printTable(portfolios.data, [
      { key: 'id', label: 'ID', width: 4 },
      { key: 'name', label: 'Name', width: 25 },
    ]);

    const portfolioId = await prompt('\nPortfolio ID: ');
    const symbol = await prompt('Cryptocurrency symbol (e.g., BTC, ETH, SOL): ');
    const quantity = await prompt('Quantity: ');
    const purchasePrice = await prompt('Purchase price (USD): ');

    const result = await apiRequest('POST', '/v2/holdings', {
      portfolioId: parseInt(portfolioId),
      symbol: symbol.toUpperCase(),
      quantity: parseFloat(quantity),
      purchasePrice: parseFloat(purchasePrice),
    });

    if (result.status === 201) {
      console.log(`✓ Holding added: ${symbol.toUpperCase()} x${quantity}`);
    } else {
      console.log('✗ Error:', result.data.error);
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

// ==================== TRANSACTION OPERATIONS ====================

/**
 * View transactions for a holding
 */
async function viewTransactions() {
  try {
    printHeader('SELECT HOLDING');
    const holdingId = await prompt('Enter holding ID: ');

    const result = await apiRequest('GET', `/v2/holdings/${holdingId}/transactions`);

    if (result.status === 200) {
      printHeader(`TRANSACTIONS - HOLDING ${holdingId}`);
      if (result.data.length > 0) {
        printTable(result.data, [
          { key: 'id', label: 'ID', width: 4 },
          { key: 'type', label: 'Type', width: 6 },
          { key: 'quantity', label: 'Qty', width: 10 },
          { key: 'price', label: 'Price', width: 10 },
          { key: 'transactionDate', label: 'Date', width: 20 },
        ]);
      } else {
        console.log('No transactions for this holding.');
      }
    } else {
      console.log('✗ Error:', result.data.error);
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

/**
 * Add transaction (buy/sell)
 */
async function addTransaction() {
  try {
    printHeader('ADD TRANSACTION');
    const holdingId = await prompt('Holding ID: ');
    const type = await prompt('Type (buy/sell): ');
    const quantity = await prompt('Quantity: ');
    const price = await prompt('Price per unit (USD): ');
    const notes = await prompt('Notes (optional): ');

    const result = await apiRequest('POST', '/v2/transactions', {
      holdingId: parseInt(holdingId),
      type: type.toLowerCase(),
      quantity: parseFloat(quantity),
      price: parseFloat(price),
      notes: notes || '',
    });

    if (result.status === 201) {
      console.log(`✓ Transaction recorded: ${type.toUpperCase()} ${quantity} @ $${price}`);
    } else {
      console.log('✗ Error:', result.data.error);
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

// ==================== PERFORMANCE OPERATIONS ====================

/**
 * View portfolio performance (main calculation)
 * Abdullah's endpoint
 */
async function viewPerformance() {
  try {
    // Get portfolios first
    const portfolios = await apiRequest('GET', '/v2/portfolios');
    if (!portfolios.data || portfolios.data.length === 0) {
      console.log('\nNo portfolios available.');
      return;
    }

    printHeader('SELECT PORTFOLIO');
    printTable(portfolios.data, [
      { key: 'id', label: 'ID', width: 4 },
      { key: 'name', label: 'Name', width: 25 },
    ]);

    const portfolioId = await prompt('\nEnter portfolio ID: ');
    const result = await apiRequest('GET', `/v2/portfolios/${portfolioId}/performance`);

    if (result.status === 200 && result.data) {
      printHeader(`PORTFOLIO PERFORMANCE - ID ${portfolioId}`);

      const summary = result.data.summary;
      console.log('\n📈 SUMMARY:');
      console.log(`  Total Invested:      $${summary.totalInvested.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      console.log(`  Total Current Value: $${summary.totalCurrentValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      console.log(`  Total Gain/Loss:     $${summary.totalGainLoss.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${summary.totalGainLossPercent.toFixed(2)}%)`);

      if (result.data.holdings && result.data.holdings.length > 0) {
        console.log('\n📊 HOLDINGS:');
        printTable(result.data.holdings, [
          { key: 'symbol', label: 'Symbol', width: 8 },
          { key: 'quantity', label: 'Qty', width: 10 },
          { key: 'currentPrice', label: 'Current $', width: 12 },
          { key: 'gainLossPercent', label: 'Gain/Loss %', width: 12 },
        ]);
      }

      console.log(`\n⏰ Fetched: ${result.data.fetchedAt}`);
    } else {
      console.log('✗ Error:', result.data?.error || 'Unknown error');
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

/**
 * View portfolio value (summary)
 * Ryan's endpoint for quick overview
 */
async function viewPortfolioValue() {
  try {
    // Get portfolios first
    const portfolios = await apiRequest('GET', '/v2/portfolios');
    if (!portfolios.data || portfolios.data.length === 0) {
      console.log('\nNo portfolios available.');
      return;
    }

    printHeader('SELECT PORTFOLIO');
    printTable(portfolios.data, [
      { key: 'id', label: 'ID', width: 4 },
      { key: 'name', label: 'Name', width: 25 },
    ]);

    const portfolioId = await prompt('\nEnter portfolio ID: ');
    const result = await apiRequest('GET', `/v2/portfolios/${portfolioId}/value`);

    if (result.status === 200 && result.data) {
      printHeader(`PORTFOLIO VALUE - ID ${portfolioId}`);

      console.log('\n💰 OVERVIEW:');
      console.log(`  Total Invested:      $${result.data.totalInvested.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      console.log(`  Total Current Value: $${result.data.totalCurrentValue.toLocaleString('en-US', { minimumFractionDigits: 2 })}`);
      console.log(`  Total Gain/Loss:     $${result.data.totalGainLoss.toLocaleString('en-US', { minimumFractionDigits: 2 })} (${result.data.totalGainLossPercent.toFixed(2)}%)`);

      console.log(`\n⏰ Fetched: ${result.data.fetchedAt}`);
    } else {
      console.log('✗ Error:', result.data?.error || 'Unknown error');
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

// ==================== PB2 WALLET, MARKET & ADMIN OPERATIONS ====================

async function smartTrade() {
  try {
    printHeader('SMART BUY / SELL (/v2/trade)');
    const symbol = (await prompt('Coin symbol (e.g., BTC, ETH, SOL): ')).toUpperCase();
    const type = (await prompt('Type (buy/sell): ')).toLowerCase();
    const quantity = parseFloat(await prompt('Quantity: '));
    const price = parseFloat(await prompt('Price USD per unit: '));
    const notes = await prompt('Notes (optional): ');

    const result = await apiRequest('POST', '/v2/trade', {
      portfolioId: currentUser?.portfolioId || undefined,
      symbol,
      type,
      quantity,
      price,
      notes,
    });

    if (result.status === 201) {
      console.log(`✓ Order ${type.toUpperCase()} executed! Cash balance: $${result.data.cashBalance}`);
    } else {
      console.log(`✗ Error (${result.status}):`, result.data?.error);
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

async function withdrawAndLogs() {
  try {
    printHeader('WITHDRAW USD & WALLET LOGS');
    const action = await prompt('1 = Withdraw USD, 2 = View Wallet Logs: ');
    if (action === '1') {
      const amountUsd = parseFloat(await prompt('Amount USD: '));
      const destination = await prompt('Destination (e.g., Bank BCA 12345): ');
      const notes = await prompt('Notes (optional): ');
      const res = await apiRequest('POST', '/v2/wallet/withdraw', {
        portfolioId: currentUser?.portfolioId || undefined,
        amountUsd,
        destination,
        notes,
      });
      if (res.status === 201) {
        console.log(`✓ ${res.data.message}. Remaining cash: $${res.data.cashBalance}`);
      } else {
        console.log(`✗ Error (${res.status}):`, res.data?.error);
      }
    } else {
      const res = await apiRequest('GET', '/v2/wallet/logs');
      if (res.status === 200) {
        printTable(res.data, [
          { key: 'id', label: 'ID', width: 4 },
          { key: 'username', label: 'User', width: 10 },
          { key: 'type', label: 'Type', width: 12 },
          { key: 'amountUsd', label: 'USD', width: 10 },
          { key: 'destination', label: 'Destination', width: 24 },
        ]);
      } else {
        console.log(`✗ Error (${res.status}):`, res.data?.error);
      }
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

async function marketAndWeather() {
  try {
    printHeader('LIVE MARKET TICKER & PALU WEATHER');
    const [tickerRes, weatherRes] = await Promise.all([
      apiRequest('GET', '/v2/market/ticker'),
      apiRequest('GET', '/v2/portfolio-weather'),
    ]);
    if (tickerRes.status === 200 && tickerRes.data?.coins) {
      console.log(`\nSource: ${tickerRes.data.source}`);
      printTable(tickerRes.data.coins, [
        { key: 'symbol', label: 'Symbol', width: 8 },
        { key: 'name', label: 'Name', width: 14 },
        { key: 'price', label: 'Price USD', width: 14 },
        { key: 'change24h', label: '24h %', width: 10 },
      ]);
    }
    if (weatherRes.status === 200) {
      const cur = weatherRes.data.current || weatherRes.data.default?.current;
      console.log(`\n🌤️  Palu Weather: ${cur?.temperature ?? '--'}°C | Humidity: ${cur?.humidity ?? '--'}% | Wind: ${cur?.windSpeed ?? '--'} km/h`);
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

async function adminConsoleMenu() {
  try {
    printHeader('ADMIN CONSOLE');
    console.log('1. List Users | 2. Top-Up USD | 3. Freeze/Unfreeze User');
    const sub = await prompt('Choose: ');
    if (sub === '1') {
      const res = await apiRequest('GET', '/v2/admin/users');
      if (res.status === 200) {
        printTable(res.data, [
          { key: 'username', label: 'Username', width: 12 },
          { key: 'role', label: 'Role', width: 8 },
          { key: 'status', label: 'Status', width: 8 },
          { key: 'portfolioId', label: 'PF ID', width: 6 },
          { key: 'cashBalance', label: 'Cash USD', width: 12 },
        ]);
      } else {
        console.log(`✗ Error (${res.status}):`, res.data?.error);
      }
    } else if (sub === '2') {
      const portfolioId = parseInt(await prompt('Target Portfolio ID: '), 10);
      const amountUsd = parseFloat(await prompt('Amount USD: '));
      const notes = await prompt('Notes: ');
      const res = await apiRequest('POST', '/v2/admin/topup', { portfolioId, amountUsd, notes });
      console.log(res.status === 200 ? `✓ ${res.data.message}` : `✗ Error (${res.status}): ${res.data?.error}`);
    } else if (sub === '3') {
      const username = await prompt('Target username: ');
      const status = await prompt('New status (active/frozen): ');
      const res = await apiRequest('PUT', `/v2/admin/users/${username}/status`, { status });
      console.log(res.status === 200 ? `✓ ${res.data.message}` : `✗ Error (${res.status}): ${res.data?.error}`);
    }
  } catch (err) {
    console.error('✗ Error:', err.message);
  }
}

// ==================== MAIN LOOP ====================

/**
 * Main client loop
 */
async function main() {
  console.clear();
  console.log('\n╔════════════════════════════════════════════════════════════╗');
  console.log('║       CRYPTOCURRENCY PORTFOLIO TRACKER - CLI CLIENT        ║');
  console.log('║  Kelompok 7 — Linolian | Abdul | Abdullah | Ryan | Yusuf   ║');
  console.log('╚════════════════════════════════════════════════════════════╝');
  console.log('\nConnecting to API at http://localhost:7777...\n');

  // Login step (API Key + JWT)
  console.log('Demo accounts: admin / admin123 (admin) | user / user123 (trader) | budi / budi123 (trader)\n');
  while (!authToken) {
    const mode = (await prompt('1 = Login, 2 = Register new trader (default: 1): ')).trim() || '1';
    if (mode === '2') {
      const displayName = await prompt('Full Name: ');
      const username = await prompt('Username: ');
      const password = await prompt('Password: ');
      const regRes = await apiRequest('POST', '/v2/register', { displayName, username, password });
      if (regRes.status === 201 && regRes.data?.token) {
        authToken = regRes.data.token;
        currentUser = regRes.data;
        console.log(`\n✓ Registered & logged in as ${currentUser.username} (Portfolio #${currentUser.portfolioId})\n`);
      } else {
        console.log('✗ Register failed:', regRes.data?.error || 'Invalid input');
      }
      continue;
    }

    const username = (await prompt('Username (default: admin): ')) || 'admin';
    const password = (await prompt('Password (default: admin123): ')) || 'admin123';
    try {
      const loginRes = await apiRequest('POST', '/v2/login', { username, password });
      if (loginRes.status === 200 && loginRes.data?.token) {
        authToken = loginRes.data.token;
        currentUser = {
          username: loginRes.data.username,
          displayName: loginRes.data.displayName,
          role: loginRes.data.role,
          portfolioId: loginRes.data.portfolioId,
        };
        console.log(`\n✓ Logged in as ${currentUser.username} (role: ${currentUser.role})\n`);
      } else {
        console.log('✗ Login failed:', loginRes.data?.error || 'Invalid credentials');
      }
    } catch (err) {
      console.error('✗ Cannot connect to API. Make sure server.js is running on port 7777.');
      rl.close();
      return;
    }
  }

  let running = true;

  while (running) {
    showMainMenu();
    const choice = await prompt('Your choice: ');

    switch (choice.trim()) {
      case '1':
        await viewPortfolios();
        break;
      case '2':
        await createPortfolio();
        break;
      case '3':
        await viewHoldings();
        break;
      case '4':
        await addHolding();
        break;
      case '5':
        await viewTransactions();
        break;
      case '6':
        await addTransaction();
        break;
      case '7':
        await viewPerformance();
        break;
      case '8':
        await viewPortfolioValue();
        break;
      case '9':
        await smartTrade();
        break;
      case '10':
        await withdrawAndLogs();
        break;
      case '11':
        await marketAndWeather();
        break;
      case '12':
        await adminConsoleMenu();
        break;
      case '0':
        console.log('\nGoodbye! 👋\n');
        running = false;
        break;
      default:
        console.log('Invalid choice. Try again.');
    }

    if (running) {
      await prompt('\nPress Enter to continue...');
      console.clear();
    }
  }

  rl.close();
}

// Start client
main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
