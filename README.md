# Cryptocurrency Portfolio Tracker API & Web Dashboard

**Project Based 2 — Rekayasa API (F09252013) | Universitas Tadulako | December 2026**

🚀 Production-ready cryptocurrency portfolio tracker built with Node.js native `http` module (no frameworks). Supports REST API (`/v1` & `/v2`), GraphQL, real-time price integration (CoinGecko + Binance + Open-Meteo), 3-layer security (API Key + scrypt + JWT + RBAC), OpenAPI 3.0.3 documentation, and Web Dashboard with live candlestick charts.

---

## 👥 Team: Kelompok 7

| Name | NIM | Role |
|------|-----|------|
| **Linolian** | F5512520060 | Lead, Database Layer, Server Setup |
| **Abdul Aziz** | F5512520065 | Portfolio & Holding CRUD |
| **Abdullah Hanif** | F5512520055 | Transactions & Performance Calculations |
| **Ryan Prasetya** | F5512520053 | CoinGecko Integration & Public APIs |
| **Yusuf Satrio Yudho** | F5512520070 | QA & Test Automation |

---

## 🚀 Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Start server (port 7777)
node server.js

# 3. Open browser
# http://localhost:7777

# 4. Login demo
# Admin: admin / admin123
# User:  user / user123
```

---

## 📁 Project Structure

```
├── server.js                              ← Main API server (2500+ lines)
├── index.html                             ← Web Dashboard (Dark Mode)
├── client.js                              ← Console CLI client
├── graphql-schema.js                      ← GraphQL type definitions
├── graphql-resolvers.js                   ← GraphQL resolvers
├── openapi.yaml                           ← OpenAPI 3.0.3 specification
├── validate-openapi.js                    ← OpenAPI validation
├── test-*.js                              ← 31 automated test cases
├── data/                                  ← JSON data files
├── laporan/                               ← Project report documentation
├── package.json                           ← Node.js config
└── .env.example                           ← Environment template
```

---

## ✨ Key Features

| Feature | Details |
|---------|---------|
| **REST API** | 20 endpoints (/v1 + /v2) |
| **GraphQL** | 10 Query + 6 Mutation |
| **Public APIs** | CoinGecko + Binance + Open-Meteo |
| **Security** | X-API-Key + scrypt + JWT + RBAC |
| **Versioning** | /v1 (read-only) & /v2 (full CRUD) |
| **Documentation** | OpenAPI 3.0.3 (806 lines) |
| **Testing** | 31 automated test cases ✅ |
| **Dashboard** | Dark Mode with live charts |
| **Database** | JSON files (no external DB) |

---

## 🧪 Run Tests

```bash
# All tests (31 cases)
node test-all.js

# Individual suites
node test-graphql.js        # 7 cases
node test-weather.js        # 6 cases
node test-versioning.js     # 6 cases
node test-security-web.js   # 12 cases

# Validate OpenAPI
node validate-openapi.js
```

---

## 📚 Documentation

- **Full README:** See `GITHUB-README.md` in this repository
- **API Docs:** See `openapi.yaml` for complete specification
- **Report:** See `laporan/LAPORAN-PROJECT-BASED-2.md` for implementation details

---

## 📋 Specifications Compliance

✅ REST API (20 endpoints)  
✅ GraphQL (10Q + 6M)  
✅ Public APIs (3 integrations)  
✅ Security (3-layer)  
✅ Versioning (/v1 & /v2)  
✅ GitHub ready  
✅ OpenAPI 3.0.3 documented  
✅ 31 automated tests (100% pass)  
✅ Web Dashboard + CLI client  

---

## 🔐 Demo Accounts

| Role | Username | Password |
|------|----------|----------|
| Admin | admin | admin123 |
| User 1 | user | user123 |
| User 2 | budi | budi123 |

---

**Status:** ✅ Production Ready  
**Last Updated:** December 7, 2026  
**License:** MIT
