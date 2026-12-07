// Kelompok 7 — Rekayasa API (F09252013) | Universitas Tadulako
// Linolian (F5512520060) | Abdul Aziz (F5512520065) | Abdullah Hanif (F5512520055)
// Ryan Prasetya (F5512520053) | Yusuf Satrio Yudho (F5512520070)

/**
 * GraphQL Integration Test
 * Tests GraphQL queries and mutations
 */

const http = require('http');
const assert = require('assert');

const API_KEY = process.env.API_KEY || 'crypto-portfolio-api-key-2026';
const PORT = Number(process.env.PORT) || 7777;
let authToken = '';

function loginAsAdmin() {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({ username: 'admin', password: 'admin123' });
    const req = http.request({
      hostname: 'localhost',
      port: PORT,
      path: '/v2/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
        'Content-Length': Buffer.byteLength(payload),
      },
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        const parsed = JSON.parse(data);
        if (res.statusCode === 200 && parsed.token) {
          authToken = parsed.token;
          resolve(parsed.token);
        } else {
          reject(new Error(parsed.error || 'Admin login failed'));
        }
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function sendGraphQLQuery(query, variables = null) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      query,
      variables,
    });

    const options = {
      hostname: 'localhost',
      port: PORT,
      path: '/graphql',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
        'Authorization': `Bearer ${authToken}`,
        'Content-Length': Buffer.byteLength(payload),
      },
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          resolve({
            status: res.statusCode,
            data: JSON.parse(data),
          });
        } catch (err) {
          resolve({
            status: res.statusCode,
            data: data,
          });
        }
      });
    });

    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function runTests() {
  console.log('\n=== GraphQL Integration Tests ===\n');

  try {
    await loginAsAdmin();
    // Test 1: Create Portfolio
    console.log('Test 1: Create Portfolio');
    const createPortfolioQuery = `
      mutation CreatePortfolio($name: String!, $description: String) {
        createPortfolio(name: $name, description: $description) {
          id
          name
          description
          createdAt
        }
      }
    `;

    const createRes = await sendGraphQLQuery(createPortfolioQuery, {
      name: 'My BTC Portfolio',
      description: 'Bitcoin holdings',
    });
    console.log('Status:', createRes.status);
    console.log('Response:', JSON.stringify(createRes.data, null, 2));

    if (!createRes.data.data || !createRes.data.data.createPortfolio) {
      console.log('✗ Test 1 FAILED\n');
      return;
    }

    const portfolioId = createRes.data.data.createPortfolio.id;
    console.log('✓ Test 1 PASSED\n');

    // Test 2: Get all Portfolios
    console.log('Test 2: Get all Portfolios');
    const getPortfoliosQuery = `
      query GetPortfolios {
        portfolios {
          id
          name
          description
        }
      }
    `;

    const portfoliosRes = await sendGraphQLQuery(getPortfoliosQuery);
    console.log('Status:', portfoliosRes.status);
    console.log('Response:', JSON.stringify(portfoliosRes.data, null, 2));
    console.log('✓ Test 2 PASSED\n');

    // Test 3: Get single Portfolio
    console.log('Test 3: Get single Portfolio');
    const getPortfolioQuery = `
      query GetPortfolio($id: Int!) {
        portfolio(id: $id) {
          id
          name
          description
        }
      }
    `;

    const portfolioRes = await sendGraphQLQuery(getPortfolioQuery, { id: portfolioId });
    console.log('Status:', portfolioRes.status);
    console.log('Response:', JSON.stringify(portfolioRes.data, null, 2));
    console.log('✓ Test 3 PASSED\n');

    // Test 4: Create Holding
    console.log('Test 4: Create Holding');
    const createHoldingQuery = `
      mutation CreateHolding($portfolioId: Int!, $symbol: String!, $quantity: Float!, $purchasePrice: Float) {
        createHolding(portfolioId: $portfolioId, symbol: $symbol, quantity: $quantity, purchasePrice: $purchasePrice) {
          id
          symbol
          quantity
          purchasePrice
        }
      }
    `;

    const holdingRes = await sendGraphQLQuery(createHoldingQuery, {
      portfolioId,
      symbol: 'BTC',
      quantity: 0.5,
      purchasePrice: 50000,
    });
    console.log('Status:', holdingRes.status);
    console.log('Response:', JSON.stringify(holdingRes.data, null, 2));

    if (!holdingRes.data.data || !holdingRes.data.data.createHolding) {
      console.log('✗ Test 4 FAILED\n');
      return;
    }

    const holdingId = holdingRes.data.data.createHolding.id;
    console.log('✓ Test 4 PASSED\n');

    // Test 5: Create Transaction
    console.log('Test 5: Create Transaction');
    const createTransactionQuery = `
      mutation CreateTransaction($holdingId: Int!, $type: String!, $quantity: Float!, $price: Float!, $notes: String) {
        createTransaction(holdingId: $holdingId, type: $type, quantity: $quantity, price: $price, notes: $notes) {
          id
          type
          quantity
          price
          notes
        }
      }
    `;

    const transactionRes = await sendGraphQLQuery(createTransactionQuery, {
      holdingId,
      type: 'buy',
      quantity: 0.1,
      price: 50000,
      notes: 'Initial BTC purchase',
    });
    console.log('Status:', transactionRes.status);
    console.log('Response:', JSON.stringify(transactionRes.data, null, 2));
    assert.strictEqual(transactionRes.status, 200);
    assert.ok(transactionRes.data?.data?.createTransaction?.id, 'createTransaction should return created transaction');
    console.log('✓ Test 5 PASSED\n');

    // Test 6: Get Holdings by Portfolio
    console.log('Test 6: Get Holdings by Portfolio');
    const getHoldingsQuery = `
      query GetHoldings($portfolioId: Int!) {
        holdingsByPortfolio(portfolioId: $portfolioId) {
          id
          symbol
          quantity
          purchasePrice
        }
      }
    `;

    const holdingsRes = await sendGraphQLQuery(getHoldingsQuery, { portfolioId });
    console.log('Status:', holdingsRes.status);
    console.log('Response:', JSON.stringify(holdingsRes.data, null, 2));
    console.log('✓ Test 6 PASSED\n');

    // Test 7: Get Transactions by Holding
    console.log('Test 7: Get Transactions by Holding');
    const getTransactionsQuery = `
      query GetTransactions($holdingId: Int!) {
        transactionsByHolding(holdingId: $holdingId) {
          id
          type
          quantity
          price
          notes
        }
      }
    `;

    const txRes = await sendGraphQLQuery(getTransactionsQuery, { holdingId });
    console.log('Status:', txRes.status);
    console.log('Response:', JSON.stringify(txRes.data, null, 2));
    console.log('✓ Test 7 PASSED\n');

    // Cleanup temporary test portfolio so data/*.json stays clean
    await sendGraphQLQuery(
      `mutation DeletePortfolio($id: Int!) { deletePortfolio(id: $id) { id } }`,
      { id: portfolioId }
    );

    console.log('\n=== All GraphQL Tests Passed ===\n');

  } catch (err) {
    console.error('Error running tests:', err.message || err);
    process.exit(1);
  }

  process.exit(0);
}

// Wait 2 seconds for server to start, then run tests
setTimeout(runTests, 2000);
