// Kelompok 7 — Rekayasa API (F09252013) | Universitas Tadulako
// Linolian (F5512520060) | Abdul Aziz (F5512520065) | Abdullah Hanif (F5512520055)
// Ryan Prasetya (F5512520053) | Yusuf Satrio Yudho (F5512520070)

/**
 * GraphQL Resolvers for Cryptocurrency Portfolio Tracker
 * Abdul's GraphQL resolvers implementation for PB2
 */

const fs = require('fs');
const path = require('path');

const dbDir = path.join(__dirname, 'data');
const portfolioPath = path.join(dbDir, 'portfolios.json');
const holdingPath = path.join(dbDir, 'holdings.json');
const transactionPath = path.join(dbDir, 'transactions.json');

/**
 * Read JSON file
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
 * Write JSON file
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
 * Get next ID
 */
function getNextId(items) {
  if (items.length === 0) return 1;
  const maxId = Math.max(...items.map(item => item.id || 0));
  return maxId + 1;
}

/**
 * Fetch current price from CoinGecko
 */
async function fetchCoinGeckoPrice(symbols) {
  const symbolToId = {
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

  try {
    const ids = symbols
      .map(sym => symbolToId[sym.toUpperCase()] || sym.toLowerCase())
      .join(',');

    if (!ids) {
      return {};
    }

    const response = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`,
      { method: 'GET' }
    );

    if (!response.ok) {
      throw new Error(`CoinGecko API error: ${response.status}`);
    }

    const data = await response.json();
    const prices = {};

    symbols.forEach(sym => {
      const geckoId = symbolToId[sym.toUpperCase()] || sym.toLowerCase();
      if (data[geckoId]) {
        prices[sym.toUpperCase()] = data[geckoId].usd;
      }
    });

    return prices;
  } catch (err) {
    console.error('CoinGecko fetch error:', err.message);
    return {};
  }
}

/**
 * GraphQL Resolvers
 */
const resolvers = {
  Query: {
    // Portfolio queries (admin sees all, user sees only own portfolio)
    portfolios: (_, __, context) => {
      const portfolios = readDB(portfolioPath);
      if (context?.user?.role === 'user') {
        return portfolios.filter(p => p.ownerUsername === context.user.username);
      }
      return portfolios;
    },

    portfolio: (_, args, context) => {
      const portfolios = readDB(portfolioPath);
      const found = portfolios.find(p => p.id === args.id);
      if (found && context?.user?.role === 'user' && found.ownerUsername !== context.user.username) {
        const err = new Error('FORBIDDEN: You can only access your own portfolio');
        err.statusCode = 403;
        throw err;
      }
      return found;
    },

    // Holding queries
    holdings: (_, __, context) => {
      const holdings = readDB(holdingPath);
      if (context?.user?.role === 'user') {
        const ownedIds = readDB(portfolioPath)
          .filter(p => p.ownerUsername === context.user.username)
          .map(p => p.id);
        return holdings.filter(h => ownedIds.includes(h.portfolioId));
      }
      return holdings;
    },

    holdingsByPortfolio: (_, args, context) => {
      if (context?.user?.role === 'user') {
        const pf = readDB(portfolioPath).find(p => p.id === args.portfolioId);
        if (pf && pf.ownerUsername !== context.user.username) {
          const err = new Error('FORBIDDEN: You can only access your own portfolio');
          err.statusCode = 403;
          throw err;
        }
      }
      const holdings = readDB(holdingPath);
      return holdings.filter(h => h.portfolioId === args.portfolioId);
    },

    holding: (_, args, context) => {
      const holdings = readDB(holdingPath);
      const found = holdings.find(h => h.id === args.id);
      if (found && context?.user?.role === 'user') {
        const pf = readDB(portfolioPath).find(p => p.id === found.portfolioId);
        if (pf && pf.ownerUsername !== context.user.username) {
          const err = new Error('FORBIDDEN: You can only access your own portfolio');
          err.statusCode = 403;
          throw err;
        }
      }
      return found;
    },

    // Transaction queries (scoped by ownership for user)
    transactions: (_, __, context) => {
      const transactions = readDB(transactionPath);
      if (context?.user?.role === 'user') {
        const ownedPortfolioIds = readDB(portfolioPath)
          .filter(p => p.ownerUsername === context.user.username)
          .map(p => p.id);
        const ownedHoldingIds = readDB(holdingPath)
          .filter(h => ownedPortfolioIds.includes(h.portfolioId))
          .map(h => h.id);
        return transactions.filter(t => ownedHoldingIds.includes(t.holdingId));
      }
      return transactions;
    },

    transactionsByHolding: (_, args, context) => {
      if (context?.user?.role === 'user') {
        const holding = readDB(holdingPath).find(h => h.id === args.holdingId);
        if (holding) {
          const pf = readDB(portfolioPath).find(p => p.id === holding.portfolioId);
          if (pf && pf.ownerUsername !== context.user.username) {
            const err = new Error('FORBIDDEN: You can only access your own portfolio');
            err.statusCode = 403;
            throw err;
          }
        }
      }
      const transactions = readDB(transactionPath);
      return transactions.filter(t => t.holdingId === args.holdingId);
    },

    // Value and Performance queries
    portfolioValue: async (_, args, context) => {
      const portfolios = readDB(portfolioPath);
      const pf = portfolios.find(p => p.id === args.portfolioId);
      if (!pf) {
        throw new Error('Portfolio not found');
      }
      if (context?.user?.role === 'user' && pf.ownerUsername !== context.user.username) {
        const err = new Error('FORBIDDEN: You can only access your own portfolio');
        err.statusCode = 403;
        throw err;
      }

      const holdings = readDB(holdingPath);
      const portfolioHoldings = holdings.filter(h => h.portfolioId === args.portfolioId);

      if (portfolioHoldings.length === 0) {
        return {
          portfolioId: args.portfolioId,
          totalInvested: 0,
          totalCurrentValue: 0,
          totalGainLoss: 0,
          totalGainLossPercent: 0,
          holdings: [],
          fetchedAt: new Date().toISOString(),
        };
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

      return {
        portfolioId: args.portfolioId,
        totalInvested: Math.round(totalInvested * 100) / 100,
        totalCurrentValue: Math.round(totalCurrentValue * 100) / 100,
        totalGainLoss: Math.round(totalGainLoss * 100) / 100,
        totalGainLossPercent: Math.round(totalGainLossPercent * 100) / 100,
        fetchedAt: new Date().toISOString(),
        holdings: holdingValues,
      };
    },

    portfolioPerformance: async (_, args, context) => {
      const portfolios = readDB(portfolioPath);
      const pf = portfolios.find(p => p.id === args.portfolioId);
      if (!pf) {
        throw new Error('Portfolio not found');
      }
      if (context?.user?.role === 'user' && pf.ownerUsername !== context.user.username) {
        const err = new Error('FORBIDDEN: You can only access your own portfolio');
        err.statusCode = 403;
        throw err;
      }

      const holdings = readDB(holdingPath);
      const transactions = readDB(transactionPath);

      const portfolioHoldings = holdings.filter(h => h.portfolioId === args.portfolioId);

      if (portfolioHoldings.length === 0) {
        return {
          portfolioId: args.portfolioId,
          summary: {
            totalInvested: 0,
            totalCurrentValue: 0,
            totalGainLoss: 0,
            totalGainLossPercent: 0,
          },
          holdings: [],
          fetchedAt: new Date().toISOString(),
        };
      }

      const symbols = portfolioHoldings.map(h => h.symbol);
      const prices = await fetchCoinGeckoPrice(symbols);

      let totalInvested = 0;
      let totalCurrentValue = 0;

      const holdingPerformance = portfolioHoldings.map(holding => {
        const holdingTransactions = transactions.filter(t => t.holdingId === holding.id);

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

      return {
        portfolioId: args.portfolioId,
        summary: {
          totalInvested: Math.round(totalInvested * 100) / 100,
          totalCurrentValue: Math.round(totalCurrentValue * 100) / 100,
          totalGainLoss: Math.round(totalGainLoss * 100) / 100,
          totalGainLossPercent: Math.round(totalGainLossPercent * 100) / 100,
        },
        holdings: holdingPerformance,
        fetchedAt: new Date().toISOString(),
      };
    },

    currentPrice: async (_, args) => {
      const holdings = readDB(holdingPath);
      const holding = holdings.find(h => h.id === args.holdingId);

      if (!holding) {
        throw new Error('Holding not found');
      }

      const prices = await fetchCoinGeckoPrice([holding.symbol]);
      const currentPrice = prices[holding.symbol.toUpperCase()] || 0;

      return {
        symbol: holding.symbol,
        currentPrice,
        fetchedAt: new Date().toISOString(),
      };
    },
  },

  Mutation: {
    // Portfolio mutations (admin only)
    createPortfolio: (_, args, context) => {
      if (!context || !context.user) {
        const err = new Error('UNAUTHORIZED: Authentication required');
        err.statusCode = 401;
        throw err;
      }
      if (context.user.role !== 'admin') {
        const err = new Error('FORBIDDEN: Admin role required to create portfolio');
        err.statusCode = 403;
        throw err;
      }
      if (!args.name) {
        throw new Error('Portfolio name is required');
      }

      const portfolios = readDB(portfolioPath);
      const portfolio = {
        id: getNextId(portfolios),
        name: args.name,
        description: args.description || '',
        ownerUsername: args.ownerUsername || context.user.username,
        cashBalance: 10000,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      portfolios.push(portfolio);
      writeDB(portfolioPath, portfolios);

      return portfolio;
    },

    deletePortfolio: (_, args, context) => {
      if (!context || !context.user) {
        const err = new Error('UNAUTHORIZED: Authentication required');
        err.statusCode = 401;
        throw err;
      }
      if (context.user.role !== 'admin') {
        const err = new Error('FORBIDDEN: Admin role required to delete portfolio');
        err.statusCode = 403;
        throw err;
      }

      const portfolios = readDB(portfolioPath);
      const holdings = readDB(holdingPath);
      const transactions = readDB(transactionPath);

      const index = portfolios.findIndex(p => p.id === args.id);
      if (index === -1) {
        throw new Error('Portfolio not found');
      }

      const portfolio = portfolios[index];
      portfolios.splice(index, 1);

      const holdingIds = holdings
        .filter(h => h.portfolioId === args.id)
        .map(h => h.id);

      const filteredHoldings = holdings.filter(h => h.portfolioId !== args.id);
      const filteredTransactions = transactions.filter(
        t => !holdingIds.includes(t.holdingId)
      );

      writeDB(portfolioPath, portfolios);
      writeDB(holdingPath, filteredHoldings);
      writeDB(transactionPath, filteredTransactions);

      return portfolio;
    },

    // Holding mutations (admin & user for own portfolio)
    createHolding: (_, args, context) => {
      if (!context || !context.user) {
        const err = new Error('UNAUTHORIZED: Authentication required');
        err.statusCode = 401;
        throw err;
      }
      if (!args.portfolioId || !args.symbol || args.quantity === undefined) {
        throw new Error('portfolioId, symbol, and quantity are required');
      }

      const portfolios = readDB(portfolioPath);
      const pf = portfolios.find(p => p.id === args.portfolioId);
      if (!pf) {
        throw new Error('Portfolio not found');
      }
      if (context.user.role === 'user' && pf.ownerUsername !== context.user.username) {
        const err = new Error('FORBIDDEN: You can only modify your own portfolio');
        err.statusCode = 403;
        throw err;
      }

      const holdings = readDB(holdingPath);
      const holding = {
        id: getNextId(holdings),
        portfolioId: args.portfolioId,
        symbol: args.symbol.toUpperCase(),
        quantity: Number(args.quantity),
        purchasePrice: Number(args.purchasePrice) || 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      holdings.push(holding);
      writeDB(holdingPath, holdings);

      return holding;
    },

    updateHolding: (_, args, context) => {
      if (!context || !context.user) {
        const err = new Error('UNAUTHORIZED: Authentication required');
        err.statusCode = 401;
        throw err;
      }
      const holdings = readDB(holdingPath);
      const holding = holdings.find(h => h.id === args.id);

      if (!holding) {
        throw new Error('Holding not found');
      }
      if (context.user.role === 'user') {
        const pf = readDB(portfolioPath).find(p => p.id === holding.portfolioId);
        if (pf && pf.ownerUsername !== context.user.username) {
          const err = new Error('FORBIDDEN: You can only modify your own portfolio');
          err.statusCode = 403;
          throw err;
        }
      }

      if (args.quantity !== undefined) {
        holding.quantity = Number(args.quantity);
      }
      if (args.purchasePrice !== undefined) {
        holding.purchasePrice = Number(args.purchasePrice);
      }

      holding.updatedAt = new Date().toISOString();
      writeDB(holdingPath, holdings);

      return holding;
    },

    deleteHolding: (_, args, context) => {
      if (!context || !context.user) {
        const err = new Error('UNAUTHORIZED: Authentication required');
        err.statusCode = 401;
        throw err;
      }
      const holdings = readDB(holdingPath);
      const transactions = readDB(transactionPath);

      const index = holdings.findIndex(h => h.id === args.id);
      if (index === -1) {
        throw new Error('Holding not found');
      }
      if (context.user.role === 'user') {
        const pf = readDB(portfolioPath).find(p => p.id === holdings[index].portfolioId);
        if (pf && pf.ownerUsername !== context.user.username) {
          const err = new Error('FORBIDDEN: You can only modify your own portfolio');
          err.statusCode = 403;
          throw err;
        }
      }

      const holding = holdings[index];
      holdings.splice(index, 1);

      const filteredTransactions = transactions.filter(
        t => t.holdingId !== args.id
      );

      writeDB(holdingPath, holdings);
      writeDB(transactionPath, filteredTransactions);

      return holding;
    },

    // Transaction mutations (admin & user - buy/sell)
    createTransaction: (_, args, context) => {
      if (!context || !context.user) {
        const err = new Error('UNAUTHORIZED: Authentication required');
        err.statusCode = 401;
        throw err;
      }
      if (!args.holdingId || !args.type || args.quantity === undefined || args.price === undefined) {
        throw new Error('holdingId, type, quantity, and price are required');
      }

      if (!['buy', 'sell'].includes(args.type)) {
        throw new Error('Type must be "buy" or "sell"');
      }

      const qty = Number(args.quantity);
      const price = Number(args.price);
      if (isNaN(qty) || qty <= 0 || isNaN(price) || price < 0) {
        throw new Error('Quantity must be > 0 and price must be >= 0');
      }

      const holdings = readDB(holdingPath);
      const holding = holdings.find(h => h.id === args.holdingId);
      if (!holding) {
        throw new Error('Holding not found');
      }

      const portfolios = readDB(portfolioPath);
      const portfolio = portfolios.find(p => p.id === holding.portfolioId);
      if (context.user.role === 'user' && portfolio && portfolio.ownerUsername !== context.user.username) {
        const err = new Error('FORBIDDEN: You can only trade on your own portfolio');
        err.statusCode = 403;
        throw err;
      }

      if (args.type === 'sell' && holding.quantity < qty) {
        throw new Error('Insufficient holding quantity to sell');
      }

      const totalValue = Math.round(qty * price * 100) / 100;
      if (args.type === 'buy') {
        if (portfolio && typeof portfolio.cashBalance === 'number' && portfolio.cashBalance < totalValue) {
          throw new Error(`Insufficient cash balance ($${portfolio.cashBalance.toFixed(2)} available)`);
        }
        if (portfolio) {
          portfolio.cashBalance = Math.round(((portfolio.cashBalance || 0) - totalValue) * 100) / 100;
          portfolio.updatedAt = new Date().toISOString();
          writeDB(portfolioPath, portfolios);
        }
        const prevValue = holding.quantity * (holding.purchasePrice || 0);
        const newQty = holding.quantity + qty;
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
        holdingId: args.holdingId,
        type: args.type,
        quantity: qty,
        price: price,
        transactionDate: args.transactionDate || new Date().toISOString(),
        notes: args.notes || '',
        createdAt: new Date().toISOString(),
      };

      transactions.push(transaction);
      writeDB(transactionPath, transactions);

      return transaction;
    },
  },
};

module.exports = resolvers;
