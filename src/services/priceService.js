import axios from "axios";

// Basic coin symbol -> coingecko id map for popular coins
const BASIC_MAP = {
  btc: "bitcoin",
  xbt: "bitcoin",
  bitcoin: "bitcoin",
  eth: "ethereum",
  ethereum: "ethereum",
  sol: "solana",
  bnb: "binancecoin",
  doge: "dogecoin",
  usdt: "tether",
  usdc: "usd-coin",
  ada: "cardano",
  xrp: "ripple",
  ton: "the-open-network"
};

const cache = new Map(); // key: `${coinId}:${currency}` -> { data, expires }

function ttlSet(key, value, ttlMs = 45_000) {
  cache.set(key, { data: value, expires: Date.now() + ttlMs });
}

function ttlGet(key) {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expires) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

export function normalize(input = "") {
  return String(input).toLowerCase().trim();
}

export async function resolveCoinId(input) {
  const k = normalize(input);
  if (BASIC_MAP[k]) return BASIC_MAP[k];
  // fallback strategy: try to fetch list once and search
  const LIST_KEY = "coinlist";
  let list = ttlGet(LIST_KEY);
  if (!list) {
    const res = await axios.get("https://api.coingecko.com/api/v3/coins/list");
    list = res.data || [];
    ttlSet(LIST_KEY, list, 6 * 60 * 60 * 1000); // 6h
  }
  const hit = list.find(
    (c) =>
      c.id.toLowerCase() === k ||
      c.symbol.toLowerCase() === k ||
      c.name.toLowerCase() === k
  );
  return hit ? hit.id : null;
}

export async function getPriceFromCoingecko(coinId, currency) {
  const key = `${coinId}:${currency}`;
  const cached = ttlGet(key);
  if (cached) return cached;

  const res = await axios.get(
    "https://api.coingecko.com/api/v3/simple/price",
    {
      params: {
        ids: coinId,
        vs_currencies: currency,
        include_24hr_change: true,
        include_market_cap: true,
        precision: 6
      },
      timeout: 8000
    }
  );

  const raw = res.data?.[coinId];
  if (!raw || raw[currency] == null) return null;

  const normalized = {
    coinId,
    currency: currency.toUpperCase(),
    price: raw[currency],
    change24h: raw[`${currency}_24h_change`],
    marketCap: raw[`${currency}_market_cap`],
    source: "coingecko",
    updatedAt: new Date().toISOString()
  };

  ttlSet(key, normalized);
  return normalized;
}

// Fallback: BTC only via blockchain.info/ticker
export async function getBtcViaBlockchain(currency) {
  const res = await axios.get("https://blockchain.info/ticker", { timeout: 8000 });
  const map = res.data || {};
  const cur = map[currency.toUpperCase()];
  if (!cur || !cur.last) return null;
  return {
    coinId: "bitcoin",
    currency: currency.toUpperCase(),
    price: cur.last,
    change24h: null, // not provided
    marketCap: null, // not provided
    source: "blockchain.info",
    updatedAt: new Date().toISOString()
  };
}

export async function getNormalizedPrice(coinInput, currencyInput) {
  const coinId = await resolveCoinId(coinInput);
  if (!coinId) return null;

  // Try CoinGecko first
  const cg = await getPriceFromCoingecko(coinId, normalize(currencyInput));
  if (cg) return cg;

  // Fallback only if it's bitcoin
  if (coinId === "bitcoin") {
    const fb = await getBtcViaBlockchain(currencyInput);
    if (fb) return fb;
  }
  return null;
}
