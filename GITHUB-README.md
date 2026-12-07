# Cryptocurrency Portfolio Tracker API & Web Dashboard

**Project Based 2 Submission — Rekayasa API (F09252013) | Universitas Tadulako | December 2026**

🚀 Production-ready cryptocurrency portfolio tracker built with Node.js native `http` module (no frameworks). Supports REST API (`/v1` & `/v2`), GraphQL, real-time price integration (CoinGecko + Binance + Open-Meteo), 3-layer security (API Key + scrypt + JWT + RBAC), OpenAPI 3.0.3 documentation, and Web Dashboard with live candlestick charts.

---

## ✨ Features

| Feature | Details |
|---------|---------|
| **REST API** | 20 endpoints: 6 for `/v1` (deprecated, snake_case) + 14 for `/v2` (active, camelCase) |
| **GraphQL** | 10 Query + 6 Mutation with role-based authorization |
| **Public APIs** | CoinGecko (OHLC data), Binance (intraday candlestick), Open-Meteo (weather) |
| **Security** | X-API-Key + scrypt password hashing + JWT Bearer (24h) + RBAC (admin/user) + ownership isolation |
| **Versioning** | /v1 (read-only) & /v2 (full CRUD) with Sunset headers |
| **Documentation** | OpenAPI 3.0.3 (806 lines, fully validated) |
| **Testing** | 31 automated test cases (100% pass rate) |
| **Dashboard** | Dark Mode with LightweightCharts (candlestick) + Chart.js (analytics) |
| **Database** | JSON file-based (no external DB required) |

---

## 👥 Team Members (Kelompok 7)

| Name | NIM | Role |
|------|-----|------|
| Linolian | F5512520060 | Lead, Database Layer, Server Setup, Demo |
| Abdul Aziz | F5512520065 | Portfolio & Holding CRUD |
| Abdullah Hanif | F5512520055 | Transactions & Performance Calculations |
| Ryan Prasetya | F5512520053 | CoinGecko Integration & Public APIs |
| Yusuf Satrio Yudho | F5512520070 | QA & Test Automation |

---

## 🚀 Quick Start

### Prerequisites
- Node.js v14+ (included: `graphql@^16.8.1`, `graphql-http@^1.22.0`)

### Installation

```bash
# 1. Clone or extract this repository
cd crypto-portfolio-project-github

# 2. Install dependencies (minimal — only GraphQL packages)
npm install

# 3. Create .env file (optional, defaults work fine)
cp .env.example .env

# 4. Start the server (runs on port 7777)
node server.js
```

**Expected output:**
```
Kelompok 7 — Linolian (F5512520060) | Abdul Aziz (F5512520065) | Abdullah Hanif (F5512520055) | Ryan Prasetya (F5512520053) | Yusuf Satrio Yudho (F5512520070)
✓ Cryptocurrency Portfolio Tracker API running on http://localhost:7777
```

### Access Points

| Endpoint | URL | Purpose |
|----------|-----|---------|
| **Web Dashboard** | http://localhost:7777 | Dark Mode UI with charts & trading |
| **REST API (v2)** | http://localhost:7777/v2/* | Main API (camelCase, full CRUD) |
| **REST API (v1)** | http://localhost:7777/v1/* | Deprecated (snake_case, GET-only) |
| **GraphQL** | http://localhost:7777/graphql | GraphQL endpoint (10Q + 6M) |
| **OpenAPI Docs** | openapi.yaml in repo | API specification (806 lines) |

### Demo Credentials

**Admin Account (Full Access):**
- Username: `admin`
- Password: `admin123`
- Access: Admin Console, all endpoints

**User Account #1 (Trader):**
- Username: `user`
- Password: `user123`
- Portfolio: Owns 1 portfolio, can trade & withdraw

**User Account #2 (Trader):**
- Username: `budi`
- Password: `budi123`
- Portfolio: Owns 1 portfolio, can trade & withdraw

---

## 🧪 Testing

### Run All Tests (31 test cases)

```bash
node test-all.js
```

**Output:** Summary of all test suites (GraphQL + Weather + Versioning + Security)

### Run Individual Test Suites

```bash
# GraphQL tests (7 cases)
node test-graphql.js

# Weather API tests (6 cases)
node test-weather.js

# Versioning tests /v1 vs /v2 (6 cases)
node test-versioning.js

# Security tests (401, 403, isolation, ownership, RBAC, OHLC) (12 cases)
node test-security-web.js
```

### Validate OpenAPI Specification

```bash
node validate-openapi.js
```

**Output:** 30 automated checks on OpenAPI structure

---

## 📁 Project Structure

```
crypto-portfolio-project-github/
├── 📄 server.js                              ← Main API server (2500+ lines)
│                                               REST endpoints, GraphQL, public API integration
├── 🌐 index.html                             ← Web Dashboard (Dark Mode)
│                                               Candlestick charts (LightweightCharts)
│                                               Portfolio display, trading, admin console
├── 💻 client.js                              ← Console client (CLI)
│                                               Login, trading, withdrawal, account management
├── ⚙️  graphql-schema.js                     ← GraphQL type definitions
├── 🔧 graphql-resolvers.js                  ← GraphQL resolver (Query & Mutation)
├── 📋 openapi.yaml                          ← OpenAPI 3.0.3 specification (806 lines)
├── ✅ validate-openapi.js                   ← OpenAPI validation script
├── 🧪 test-all.js                           ← Aggregate test runner (31 cases)
├── 🧪 test-graphql.js                       ← GraphQL test suite (7 cases)
├── 🧪 test-weather.js                       ← Weather API test suite (6 cases)
├── 🧪 test-versioning.js                    ← Versioning test suite (6 cases)
├── 🧪 test-security-web.js                  ← Security test suite (12 cases)
├── 📂 data/                                  ← JSON data files
│   ├── portfolios.json
│   ├── holdings.json
│   ├── transactions.json
│   ├── users.json
│   └── wallet-logs.json
├── 📂 laporan/                               ← Project report (Markdown)
│   ├── README.md
│   └── LAPORAN-PROJECT-BASED-2.md
├── 📂 Cryptocurrency Portfolio Tracker API/  ← Postman collection & OpenAPI docs
├── 📄 package.json                           ← Node.js dependencies & scripts
├── 📄 package-lock.json                      ← Exact dependency versions
├── 📄 .env.example                           ← Environment variables template
├── 📄 .gitignore                             ← Git exclusions
└── 📄 README.md                              ← Original project README
```

---

## 🔐 Security Features

### Layer 1: API Key (Application Identification)
```bash
# Every request requires X-API-Key header
curl -H "X-API-Key: your-api-key" http://localhost:7777/v2/portfolios
```

### Layer 2: Password Hashing & JWT Token (User Authentication)
- Passwords hashed with **scrypt** (Node.js crypto module)
- Login returns **JWT Bearer Token** (24-hour validity)
- Token required for all authenticated endpoints

```bash
# Login to get token
curl -X POST http://localhost:7777/v2/login \
  -H "X-API-Key: your-api-key" \
  -d '{"username":"user","password":"user123"}'

# Use token in subsequent requests
curl -H "Authorization: Bearer <token>" http://localhost:7777/v2/portfolios
```

### Layer 3: Role-Based Access Control (RBAC) & Ownership Isolation
- **Admin role:** Full access to all endpoints + Admin Console
- **User role:** Access only own portfolio, can trade & withdraw
- Ownership checks prevent cross-user data access

---

## 📊 API Endpoints Overview

### REST API v2 (Primary — camelCase, full CRUD)

**Authentication (3 endpoints)**
- `POST /v2/register` — Create new user account
- `POST /v2/login` — Authenticate & get JWT token
- `GET /v2/me` — Get current user info

**Portfolio Management (3 endpoints)**
- `GET /v2/portfolios` — Fetch all user portfolios
- `GET /v2/portfolios/:id` — Fetch specific portfolio
- `POST /v2/portfolios` — Create new portfolio

**Holdings (3 endpoints)**
- `GET /v2/holdings/:portfolioId` — Fetch holdings
- `POST /v2/holdings` — Add holding
- `PUT /v2/holdings/:id` — Update holding

**Trading (3 endpoints)**
- `POST /v2/trade/buy` — Buy cryptocurrency
- `POST /v2/trade/sell` — Sell cryptocurrency
- `POST /v2/trade/smart` — Smart trade execution

**Wallet & Withdrawal (2 endpoints)**
- `GET /v2/wallet/balance` — Get USD balance
- `POST /v2/wallet/withdraw` — Withdraw USD

**Admin Operations (1 endpoint)**
- `POST /v2/admin/top-up` — Top-up user balance (admin only)

### REST API v1 (Deprecated — snake_case, GET-only)

- `/v1/portfolios` → `/v1/portfolio_list`
- `/v1/holdings/:portfolioId` → `/v1/holdings_list/:portfolio_id`
- `/v1/performance/:portfolioId` → `/v1/performance_metrics/:portfolio_id`
- Plus 3 more read-only endpoints

### GraphQL Endpoint

**URL:** `POST /graphql`

**Available Queries (10):**
- `portfolios` — List all user portfolios
- `portfolioById(id)` — Get single portfolio
- `holdings(portfolioId)` — Get holdings for portfolio
- `transactions(holdingId)` — Get transaction history
- `currentPrice(symbol)` — Get real-time price (CoinGecko)
- `marketOHLC(symbol)` — Get candlestick data (Binance)
- `weatherData(city)` — Get weather (Open-Meteo)
- Plus 3 more queries

**Available Mutations (6):**
- `createPortfolio(name)` — Create portfolio
- `addHolding(portfolioId, symbol, amount)` — Add holding
- `executeTrade(buyAsset, sellAsset)` — Execute trade
- Plus 3 more mutations

---

## 🌐 Public API Integrations

### 1. CoinGecko API
- **Purpose:** Real-time cryptocurrency prices & OHLC data
- **Endpoint Used:** `/simple/price`, `/coins/{id}/market_chart`
- **Fail-safe:** Server caches prices; falls back to cached value if API down

### 2. Binance API
- **Purpose:** Intraday candlestick data for charting
- **Endpoint Used:** `/api/v3/klines`
- **Fail-safe:** Returns last cached OHLC; prevents crash on timeout

### 3. Open-Meteo API
- **Purpose:** Weather data (default: Palu, Sulawesi Tengah)
- **Endpoint Used:** `/v1/forecast`
- **Fail-safe:** Server gracefully handles timeouts; returns last known data

---

## 📖 Documentation

### OpenAPI Specification
- **File:** `openapi.yaml` (806 lines)
- **Version:** OpenAPI 3.0.3
- **Validation:** 30 automated checks (all passing)
- **Coverage:** All 20 REST endpoints + response schemas + security schemes

### View OpenAPI in Swagger UI
1. Go to [Swagger Editor Online](https://editor.swagger.io/)
2. Paste contents of `openapi.yaml`
3. Explore interactive API documentation

### Postman Collection
- Located in `Cryptocurrency Portfolio Tracker API/` folder
- Import to Postman for one-click testing

---

## 🔄 Git Workflow & Commits

### Branches
- `main` — Production-ready code (all tests passing)
- `feature/*` — Feature branches (one per team member)
  - `feature/linolian-db` — Database layer
  - `feature/abdul-crud` — Portfolio & Holding CRUD
  - `feature/abdullah-calc` — Transactions & calculations
  - `feature/ryan-coingecko` — Public API integration
  - `feature/yusuf-testing` — Test automation

### Tags
- `v2.0.0` — Final submission version
- `v1.0.0` — Project Based 1 (earlier version)

### Commit Convention
```
[Feature] Brief description
- Detail 1
- Detail 2

Co-authored-by: Team Member <stambuk>
```

---

## 🧪 Test Coverage

| Test Suite | Cases | Status |
|-----------|-------|--------|
| GraphQL Operations | 7 | ✅ PASS |
| Weather API Integration | 6 | ✅ PASS |
| Versioning (/v1 vs /v2) | 6 | ✅ PASS |
| Security & RBAC | 12 | ✅ PASS |
| **TOTAL** | **31** | **✅ 100%** |

**Run all tests:**
```bash
node test-all.js
```

---

## 📋 Specifications Compliance

✅ **1. REST API** — 20 endpoints (6+14) with status codes  
✅ **2. GraphQL** — 10 Query + 6 Mutation with RBAC  
✅ **3. Public APIs** — CoinGecko + Binance + Open-Meteo integration  
✅ **4. Security** — X-API-Key + scrypt + JWT + RBAC + ownership  
✅ **5. Versioning** — /v1 (deprecated) & /v2 (active) with Sunset  
✅ **6. GitHub** — Branches, commits, tags (ready to push)  
✅ **7. Documentation** — OpenAPI 3.0.3 (806 lines, validated)  
✅ **8. Testing** — 31 automated test cases (100% pass)  
✅ **9. Client Console** — CLI tool with login & trading support  

---

## 📝 Usage Examples

### Create Portfolio (via CLI)

```bash
node client.js
# Enter: register
# Username: newuser
# Password: newpass123
# Then: login (use newuser/newpass123)
# Then: create-portfolio
# Portfolio Name: My Crypto Stash
```

### Add Holdings (via REST API)

```bash
curl -X POST http://localhost:7777/v2/holdings \
  -H "X-API-Key: default-key" \
  -H "Authorization: Bearer <your-jwt-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "portfolioId": 1,
    "symbol": "BTC",
    "amount": 0.5,
    "purchasePrice": 45000
  }'
```

### Query Holdings (via GraphQL)

```graphql
query {
  holdings(portfolioId: 1) {
    id
    symbol
    amount
    currentPrice
    totalValue
  }
}
```

### Trade (via Web Dashboard)

1. Open http://localhost:7777
2. Login with `user` / `user123`
3. Click "Trade" tab
4. Select buying asset (e.g., BTC)
5. Select selling asset (e.g., ETH)
6. Click "Execute Trade"

---

## 🛠️ Development & Troubleshooting

### Port Already in Use
If port 7777 is occupied:
```bash
# Kill process using port 7777
lsof -ti:7777 | xargs kill -9  # macOS/Linux
Get-Process -Id (Get-NetTCPConnection -LocalPort 7777).OwningProcess | Stop-Process  # Windows
```

### Environment Variables
Copy `.env.example` to `.env` to override defaults:
```env
PORT=7777
API_KEY=your-secret-key
COINGECKO_API=https://api.coingecko.com/api/v3
BINANCE_API=https://api.binance.com
```

### Debug Mode
Add console logging by editing `server.js`:
```javascript
const DEBUG = true; // Set to true for verbose logging
```

---

## 📚 Learning Outcomes

Through this project, we learned:
- Building **production-ready APIs** without frameworks (Node.js native `http`)
- Implementing **multi-layer security** (API Key + hashing + JWT + RBAC)
- **Real-time data integration** with public APIs (CoinGecko, Binance, Open-Meteo)
- **API versioning** strategies & deprecation patterns
- **OpenAPI documentation** for standardized API specs
- **Automated testing** with 31 test cases covering all scenarios
- **GraphQL** as alternative to REST
- **Git workflow** with feature branches & clean commits
- **Web Dashboard** with live charts & interactivity

---

## 📄 License

MIT License — See LICENSE file for details

---

## 👨‍💻 Acknowledgments

- **Professor/Instructor:** Guidance on API standards & best practices
- **Universitas Tadulako:** Course infrastructure & resources
- **Open-source libraries:** graphql, graphql-http
- **Public APIs:** CoinGecko, Binance, Open-Meteo (free tier)

---

## 📞 Contact & Support

For questions about this project:
- Create an **GitHub Issue** on this repository
- Contact via university email (provided in submission)

---

**Last Updated:** December 7, 2026  
**Status:** ✅ Production Ready — Ready for Demo & Interview  
**Submission:** Project Based 2 (Sub-CPMK 5) — Rekayasa API (F09252013)

