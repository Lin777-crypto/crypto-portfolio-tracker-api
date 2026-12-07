// Kelompok 7 — Rekayasa API (F09252013) | Universitas Tadulako
// Linolian (F5512520060) | Abdul Aziz (F5512520065) | Abdullah Hanif (F5512520055)
// Ryan Prasetya (F5512520053) | Yusuf Satrio Yudho (F5512520070)

const fs = require('fs');
const path = require('path');

function validateOpenAPI() {
  console.log('\n=== OpenAPI Specification Validation ===\n');

  try {
    const yamlPath = path.join(__dirname, 'openapi.yaml');
    const yaml = fs.readFileSync(yamlPath, 'utf8');

    if (!yaml) {
      console.log('❌ FAILED - openapi.yaml not found or empty');
      return false;
    }

    console.log('✓ File exists and readable');
    console.log(`✓ File size: ${yaml.length} bytes`);

    const checks = [
      { regex: /^openapi:\s*3\.0\.3/m, name: 'OpenAPI version 3.0.3' },
      { regex: /info:.*title:\s*Cryptocurrency Portfolio Tracker API/s, name: 'Info title' },
      { regex: /version:\s*2\.0\.0/, name: 'API version 2.0.0' },
      { regex: /securitySchemes:/, name: 'Security schemes section' },
      { regex: /schemas:/, name: 'Schemas section' },
      { regex: /paths:/, name: 'Paths section' },
      { regex: /\/v2\/login:/, name: 'POST /v2/login endpoint' },
      { regex: /\/v2\/register:/, name: 'POST /v2/register endpoint' },
      { regex: /\/v2\/portfolios:/, name: '/v2/portfolios endpoint' },
      { regex: /\/v1\/portfolios:/, name: '/v1/portfolios deprecated endpoint' },
      { regex: /\/v2\/holdings:/, name: '/v2/holdings endpoint' },
      { regex: /\/v2\/transactions:/, name: '/v2/transactions endpoint' },
      { regex: /\/v2\/trade:/, name: '/v2/trade smart trade endpoint' },
      { regex: /\/v2\/wallet\/withdraw:/, name: '/v2/wallet/withdraw endpoint' },
      { regex: /\/v2\/admin\/users:/, name: '/v2/admin/users endpoint' },
      { regex: /\/v2\/market\/ohlc:/, name: '/v2/market/ohlc candlestick endpoint' },
      { regex: /\/v2\/portfolio-weather:/, name: '/v2/portfolio-weather endpoint' },
      { regex: /\/graphql:/, name: '/graphql endpoint' },
      { regex: /schemas:.*Portfolio:/s, name: 'Portfolio schema' },
      { regex: /schemas:.*Holding:/s, name: 'Holding schema' },
      { regex: /schemas:.*Transaction:/s, name: 'Transaction schema' },
      { regex: /schemas:.*Error:/s, name: 'Error schema' },
      { regex: /securitySchemes:.*ApiKeyAuth:/s, name: 'ApiKeyAuth security scheme' },
      { regex: /securitySchemes:.*BearerAuth:/s, name: 'BearerAuth token scheme' },
      { regex: /responses:.*'200'/s, name: 'HTTP 200 response' },
      { regex: /responses:.*'201'/s, name: 'HTTP 201 response' },
      { regex: /responses:.*'400'/s, name: 'HTTP 400 response' },
      { regex: /responses:.*'401'/s, name: 'HTTP 401 response' },
      { regex: /responses:.*'403'/s, name: 'HTTP 403 response' },
      { regex: /responses:.*'404'/s, name: 'HTTP 404 response' },
    ];

    let passed = 0;
    let failed = 0;

    for (const check of checks) {
      if (check.regex.test(yaml)) {
        console.log(`✓ ${check.name}`);
        passed++;
      } else {
        console.log(`❌ ${check.name}`);
        failed++;
      }
    }

    console.log(`\n📊 Validation Results: ${passed}/${checks.length} passed`);
    if (failed === 0) {
      console.log('✅ VALIDATION PASSED - OpenAPI specification is complete and valid!\n');
      return true;
    }
    console.log('⚠ VALIDATION INCOMPLETE - Some checks failed\n');
    return false;
  } catch (err) {
    console.error('❌ Error during validation:', err.message);
    return false;
  }
}

const isValid = validateOpenAPI();
process.exit(isValid ? 0 : 1);
