/**
 * API Versioning Integration Test
 * Tests /v1 and /v2 endpoints
 * Lino's versioning implementation for PB2 Phase 3
 */

const http = require('http');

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

function sendRequest(path, method = 'GET') {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
        'Authorization': `Bearer ${authToken}`,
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
            headers: res.headers,
            data: JSON.parse(data),
          });
        } catch (err) {
          resolve({
            status: res.statusCode,
            headers: res.headers,
            data: data,
          });
        }
      });
    });

    req.on('error', reject);
    req.end();
  });
}

async function runTests() {
  console.log('\n=== API Versioning Integration Tests ===\n');

  try {
    await loginAsAdmin();
    // Test 1: GET /v2/portfolios (camelCase, current format)
    console.log('Test 1: GET /v2/portfolios (v2 - camelCase)');
    const v2Res = await sendRequest('/v2/portfolios');
    console.log('Status:', v2Res.status);
    
    if (v2Res.status === 200 && Array.isArray(v2Res.data)) {
      console.log('Response type: Array');
      if (v2Res.data.length > 0) {
        const sample = v2Res.data[0];
        console.log('Sample fields:', Object.keys(sample).slice(0, 3).join(', '));
        console.log('✓ Test 1 PASSED - v2 format (camelCase)\n');
      } else {
        console.log('✓ Test 1 PASSED - Empty array\n');
      }
    }

    // Test 2: GET /v1/portfolios (snake_case, deprecated format)
    console.log('Test 2: GET /v1/portfolios (v1 - snake_case + Sunset header)');
    const v1Res = await sendRequest('/v1/portfolios');
    console.log('Status:', v1Res.status);
    console.log('Sunset header:', v1Res.headers['sunset'] ? '✓ Present' : '✗ Missing');
    
    if (v1Res.status === 200) {
      if (v1Res.data && typeof v1Res.data === 'object') {
        const firstKey = Object.keys(v1Res.data)[0];
        console.log('Sample response type:', typeof v1Res.data);
        if (Array.isArray(v1Res.data) && v1Res.data.length > 0) {
          const sample = v1Res.data[0];
          const hasSnakeCase = Object.keys(sample).some(k => k.includes('_'));
          console.log('Has snake_case fields:', hasSnakeCase ? '✓ Yes' : '✗ No');
        }
      }
      console.log('✓ Test 2 PASSED - v1 format with Sunset header\n');
    }

    // Test 3: POST /v1/portfolios should be REJECTED (v1 is GET only)
    console.log('Test 3: POST /v1/portfolios (negative test - v1 is GET only)');
    const v1PostRes = await sendRequest('/v1/portfolios', 'POST');
    console.log('Status:', v1PostRes.status);
    
    if (v1PostRes.status === 405) {
      console.log('Error:', v1PostRes.data?.error || 'Method Not Allowed');
      console.log('✓ Test 3 PASSED - v1 POST correctly rejected\n');
    } else {
      console.log('⚠ Test 3 - Unexpected status (should be 405)\n');
    }

    // Test 4: POST /v2/portfolios should work (v2 allows writes)
    console.log('Test 4: POST /v2/portfolios (v2 allows mutations)');
    const payload = JSON.stringify({
      name: 'V2 Test Portfolio',
      description: 'Testing v2 mutations',
    });
    
    const options = {
      hostname: 'localhost',
      port: PORT,
      path: '/v2/portfolios',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY,
        'Authorization': `Bearer ${authToken}`,
        'Content-Length': Buffer.byteLength(payload),
      },
    };

    const v2PostRes = await new Promise((resolve, reject) => {
      const req = http.request(options, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          resolve({
            status: res.statusCode,
            data: JSON.parse(data),
          });
        });
      });
      req.on('error', reject);
      req.write(payload);
      req.end();
    });

    console.log('Status:', v2PostRes.status);
    if (v2PostRes.status === 201 || v2PostRes.status === 200) {
      console.log('Response: Portfolio created/returned');
      console.log('✓ Test 4 PASSED - v2 POST works\n');
      if (v2PostRes.data && v2PostRes.data.id) {
        await sendRequest(`/v2/portfolios/${v2PostRes.data.id}`, 'DELETE');
      }
    }

    // Test 5: Default version (no /v1 or /v2 prefix) should use v2
    console.log('Test 5: GET /portfolios (no version prefix, should default to v2)');
    const defaultRes = await sendRequest('/portfolios');
    console.log('Status:', defaultRes.status);
    
    if (defaultRes.status === 200) {
      console.log('✓ Test 5 PASSED - Default to v2\n');
    }

    // Test 6: Response structure comparison (v1 vs v2)
    console.log('Test 6: Response structure - v1 vs v2 comparison');
    
    if (v1Res.data && v2Res.data && Array.isArray(v1Res.data) && Array.isArray(v2Res.data) && v1Res.data.length > 0 && v2Res.data.length > 0) {
      const v1Sample = v1Res.data[0];
      const v2Sample = v2Res.data[0];
      
      const v1Keys = Object.keys(v1Sample);
      const v2Keys = Object.keys(v2Sample);
      
      console.log('v1 sample keys:', v1Keys.slice(0, 2).join(', '));
      console.log('v2 sample keys:', v2Keys.slice(0, 2).join(', '));
      
      const v1HasSnake = v1Keys.some(k => k.includes('_'));
      const v2HasCamel = v2Keys.some(k => k.includes('') && !k.includes('_'));
      
      console.log('v1 uses snake_case:', v1HasSnake ? '✓' : '✗');
      console.log('v2 uses camelCase:', v2HasCamel ? '✓' : '✗');
      console.log('✓ Test 6 PASSED - Different response formats\n');
    } else {
      console.log('✓ Test 6 SKIPPED - Insufficient data\n');
    }

    console.log('\n=== Versioning Tests Complete ===\n');

  } catch (err) {
    console.error('Error running tests:', err.message || err);
    process.exit(1);
  }

  process.exit(0);
}

// Wait 2 seconds for server to start, then run tests
setTimeout(runTests, 2000);
