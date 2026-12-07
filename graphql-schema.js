// Kelompok 7 — Rekayasa API (F09252013) | Universitas Tadulako
// Linolian (F5512520060) | Abdul Aziz (F5512520065) | Abdullah Hanif (F5512520055)
// Ryan Prasetya (F5512520053) | Yusuf Satrio Yudho (F5512520070)

/**
 * GraphQL Schema for Cryptocurrency Portfolio Tracker
 * Abdul's GraphQL implementation for PB2
 */

const { GraphQLSchema, GraphQLObjectType, GraphQLString, GraphQLInt, GraphQLFloat, GraphQLList, GraphQLNonNull, GraphQLBoolean } = require('graphql');

/**
 * Portfolio Type
 */
const PortfolioType = new GraphQLObjectType({
  name: 'Portfolio',
  description: 'A cryptocurrency portfolio belonging to a user',
  fields: () => ({
    id: { type: new GraphQLNonNull(GraphQLInt) },
    name: { type: new GraphQLNonNull(GraphQLString) },
    description: { type: GraphQLString },
    ownerUsername: { type: GraphQLString },
    cashBalance: { type: GraphQLFloat },
    createdAt: { type: new GraphQLNonNull(GraphQLString) },
    updatedAt: { type: new GraphQLNonNull(GraphQLString) },
  }),
});

/**
 * Holding Type
 */
const HoldingType = new GraphQLObjectType({
  name: 'Holding',
  description: 'A cryptocurrency holding in a portfolio',
  fields: () => ({
    id: { type: new GraphQLNonNull(GraphQLInt) },
    portfolioId: { type: new GraphQLNonNull(GraphQLInt) },
    symbol: { type: new GraphQLNonNull(GraphQLString) },
    quantity: { type: new GraphQLNonNull(GraphQLFloat) },
    purchasePrice: { type: new GraphQLNonNull(GraphQLFloat) },
    createdAt: { type: new GraphQLNonNull(GraphQLString) },
    updatedAt: { type: new GraphQLNonNull(GraphQLString) },
  }),
});

/**
 * Transaction Type
 */
const TransactionType = new GraphQLObjectType({
  name: 'Transaction',
  description: 'A buy/sell transaction',
  fields: () => ({
    id: { type: new GraphQLNonNull(GraphQLInt) },
    holdingId: { type: new GraphQLNonNull(GraphQLInt) },
    type: { type: new GraphQLNonNull(GraphQLString) }, // 'buy' or 'sell'
    quantity: { type: new GraphQLNonNull(GraphQLFloat) },
    price: { type: new GraphQLNonNull(GraphQLFloat) },
    transactionDate: { type: new GraphQLNonNull(GraphQLString) },
    notes: { type: GraphQLString },
    createdAt: { type: new GraphQLNonNull(GraphQLString) },
  }),
});

/**
 * CurrentPrice Type
 */
const CurrentPriceType = new GraphQLObjectType({
  name: 'CurrentPrice',
  description: 'Current price of a cryptocurrency',
  fields: () => ({
    symbol: { type: new GraphQLNonNull(GraphQLString) },
    currentPrice: { type: new GraphQLNonNull(GraphQLFloat) },
    fetchedAt: { type: new GraphQLNonNull(GraphQLString) },
  }),
});

/**
 * HoldingValue Type
 */
const HoldingValueType = new GraphQLObjectType({
  name: 'HoldingValue',
  description: 'Value calculation for a holding',
  fields: () => ({
    holdingId: { type: new GraphQLNonNull(GraphQLInt) },
    symbol: { type: new GraphQLNonNull(GraphQLString) },
    quantity: { type: new GraphQLNonNull(GraphQLFloat) },
    purchasePrice: { type: new GraphQLNonNull(GraphQLFloat) },
    currentPrice: { type: new GraphQLNonNull(GraphQLFloat) },
    invested: { type: new GraphQLNonNull(GraphQLFloat) },
    currentValue: { type: new GraphQLNonNull(GraphQLFloat) },
    gainLoss: { type: new GraphQLNonNull(GraphQLFloat) },
    gainLossPercent: { type: new GraphQLNonNull(GraphQLFloat) },
  }),
});

/**
 * PortfolioValue Type
 */
const PortfolioValueType = new GraphQLObjectType({
  name: 'PortfolioValue',
  description: 'Portfolio value summary',
  fields: () => ({
    portfolioId: { type: new GraphQLNonNull(GraphQLInt) },
    totalInvested: { type: new GraphQLNonNull(GraphQLFloat) },
    totalCurrentValue: { type: new GraphQLNonNull(GraphQLFloat) },
    totalGainLoss: { type: new GraphQLNonNull(GraphQLFloat) },
    totalGainLossPercent: { type: new GraphQLNonNull(GraphQLFloat) },
    fetchedAt: { type: new GraphQLNonNull(GraphQLString) },
    holdings: { type: new GraphQLList(HoldingValueType) },
  }),
});

/**
 * HoldingPerformance Type
 */
const HoldingPerformanceType = new GraphQLObjectType({
  name: 'HoldingPerformance',
  description: 'Performance metrics for a holding',
  fields: () => ({
    holdingId: { type: new GraphQLNonNull(GraphQLInt) },
    symbol: { type: new GraphQLNonNull(GraphQLString) },
    quantity: { type: new GraphQLNonNull(GraphQLFloat) },
    currentPrice: { type: new GraphQLNonNull(GraphQLFloat) },
    averageCostPerUnit: { type: new GraphQLNonNull(GraphQLFloat) },
    investedAmount: { type: new GraphQLNonNull(GraphQLFloat) },
    currentValue: { type: new GraphQLNonNull(GraphQLFloat) },
    gainLoss: { type: new GraphQLNonNull(GraphQLFloat) },
    gainLossPercent: { type: new GraphQLNonNull(GraphQLFloat) },
    transactionCount: { type: new GraphQLNonNull(GraphQLInt) },
  }),
});

/**
 * PerformanceSummary Type
 */
const PerformanceSummaryType = new GraphQLObjectType({
  name: 'PerformanceSummary',
  description: 'Portfolio performance summary',
  fields: () => ({
    totalInvested: { type: new GraphQLNonNull(GraphQLFloat) },
    totalCurrentValue: { type: new GraphQLNonNull(GraphQLFloat) },
    totalGainLoss: { type: new GraphQLNonNull(GraphQLFloat) },
    totalGainLossPercent: { type: new GraphQLNonNull(GraphQLFloat) },
  }),
});

/**
 * PortfolioPerformance Type
 */
const PortfolioPerformanceType = new GraphQLObjectType({
  name: 'PortfolioPerformance',
  description: 'Complete portfolio performance',
  fields: () => ({
    portfolioId: { type: new GraphQLNonNull(GraphQLInt) },
    summary: { type: new GraphQLNonNull(PerformanceSummaryType) },
    holdings: { type: new GraphQLList(HoldingPerformanceType) },
    fetchedAt: { type: new GraphQLNonNull(GraphQLString) },
  }),
});

module.exports = {
  PortfolioType,
  HoldingType,
  TransactionType,
  CurrentPriceType,
  PortfolioValueType,
  HoldingPerformanceType,
  PortfolioPerformanceType,
};
