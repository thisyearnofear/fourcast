/**
 * MCP (Model Context Protocol) Server endpoint.
 * Exposes Fourcast's Bright Data intelligence pipeline as MCP tools,
 * allowing AI agents (Claude, Cursor, LangChain, CrewAI) to query
 * live web data and market intelligence directly.
 *
 * Tools exposed:
 *  - search_web: Bright Data SERP API for structured search results
 *  - scrape_page: Bright Data Scraping Browser for JS-rendered pages
 *  - analyze_market: Full intelligence pipeline (SERP + scrape + AI synthesis)
 *  - get_market_odds: Live prediction market odds from Polymarket/Kalshi
 */

export const runtime = 'nodejs';
export const maxDuration = 60;

const APP_URL = process.env.NEXT_PUBLIC_HOST || 'https://fourcastapp.vercel.app';

const TOOLS = [
  {
    name: 'search_web',
    description: 'Search the live web via Bright Data SERP API. Returns structured Google results with organic listings, knowledge panels, and People Also Ask data. Bypasses rate limits and bot detection.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search query' },
        country: { type: 'string', description: 'Country code (default: us)', default: 'us' },
      },
      required: ['query'],
    },
  },
  {
    name: 'scrape_page',
    description: 'Scrape a JavaScript-rendered web page via Bright Data Scraping Browser. Handles CAPTCHAs, bot detection, and geo-blocks. Returns extracted text content with informative sentences.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'URL to scrape' },
      },
      required: ['url'],
    },
  },
  {
    name: 'analyze_market',
    description: 'Run the full Fourcast intelligence pipeline on a prediction market question. Uses Bright Data SERP API + Scraping Browser + Web Unlocker to gather evidence, then synthesizes with AI to produce a probability estimate and edge detection.',
    inputSchema: {
      type: 'object',
      properties: {
        question: { type: 'string', description: 'Market question to analyze (e.g., "Will Bitcoin exceed $150K by August 2026?")' },
        market_odds: { type: 'number', description: 'Current market probability (0-1) to compare against', default: null },
      },
      required: ['question'],
    },
  },
  {
    name: 'get_market_odds',
    description: 'Get live prediction market odds from Polymarket and Kalshi. Returns current prices, volume, and market metadata.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term for finding markets' },
        platform: { type: 'string', enum: ['polymarket', 'kalshi', 'both'], default: 'both' },
      },
      required: ['query'],
    },
  },
  {
    name: 'edge_verdict',
    description: 'Get the Social Edge verdict for an asset: STRONG/FOLLOW/NO EDGE call with signed score, confidence, and plain-language drivers computed from verified-trader positioning (smart money vs crowd, crowd fade, early opportunities, trending, theses, and audited trader records).',
    inputSchema: {
      type: 'object',
      properties: {
        asset: { type: 'string', description: 'Asset symbol or name, e.g. "BTC" or "Bitcoin"' },
      },
      required: ['asset'],
    },
  },
  {
    name: 'edge_receipts',
    description: 'Get source-linked trade receipts for an asset from the Social Edge board: each call traced to its original post with trader identity, direction, timing, first-vs-late call order, and audited 1D/7D/30D track record.',
    inputSchema: {
      type: 'object',
      properties: {
        asset: { type: 'string', description: 'Asset symbol or name, e.g. "ETH"' },
        limit: { type: 'number', description: 'Max receipts (default 5, max 12)', default: 5 },
      },
      required: ['asset'],
    },
  },
  {
    name: 'edge_pod',
    description: 'Build a Trader Pod: pick 3-5 verified traders by Centaur id and get pod consensus (where members independently agree), position-overlap independence score, merged call tape, and audited per-trader performance.',
    inputSchema: {
      type: 'object',
      properties: {
        trader_ids: { type: 'array', items: { type: 'number' }, description: 'Centaur trader ids (3-5)' },
      },
      required: ['trader_ids'],
    },
  },
];

async function handleInitialize() {
  return {
    protocolVersion: '2024-11-05',
    capabilities: {
      tools: {},
    },
    serverInfo: {
      name: 'fourcast-intelligence',
      version: '1.0.0',
      description: 'Prediction market intelligence powered by Bright Data live web scraping',
    },
  };
}

async function handleToolsList() {
  return { tools: TOOLS };
}

async function handleToolCall(name, args) {
  switch (name) {
    case 'search_web': {
      const { brightDataService } = await import('@/services/brightDataService.js');
      if (!brightDataService.isAvailable()) {
        return { content: [{ type: 'text', text: 'Bright Data SERP API not configured. Set BRIGHT_DATA_API_KEY and BRIGHT_DATA_SERP_ZONE.' }], isError: true };
      }
      const results = await brightDataService.search(args.query, { gl: args.country || 'us' });
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            query: args.query,
            results: (results.organic || []).slice(0, 8).map(r => ({
              title: r.title,
              url: r.link,
              snippet: r.description,
              source: r.source,
            })),
            knowledge: results.knowledge || null,
            people_also_ask: results.people_also_ask || [],
            powered_by: 'Bright Data SERP API',
          }, null, 2),
        }],
      };
    }

    case 'scrape_page': {
      const { brightDataService } = await import('@/services/brightDataService.js');
      if (!brightDataService.sbrEnabled && !brightDataService.unlockerEnabled) {
        return { content: [{ type: 'text', text: 'Bright Data Scraping Browser / Web Unlocker not configured.' }], isError: true };
      }

      let result;
      if (brightDataService.sbrEnabled) {
        result = await brightDataService.scrapeWithBrowser(args.url);
      } else {
        result = await brightDataService.fetchWithUnlocker(args.url);
      }

      if (!result) {
        return { content: [{ type: 'text', text: `Failed to scrape ${args.url}` }], isError: true };
      }

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            url: result.url || args.url,
            title: result.title || null,
            content: (result.text || result.content || '').slice(0, 12000),
            charCount: result.charCount || (result.content || '').length,
            sentenceCount: result.sentenceCount || null,
            powered_by: brightDataService.sbrEnabled ? 'Bright Data Scraping Browser' : 'Bright Data Web Unlocker',
          }, null, 2),
        }],
      };
    }

    case 'analyze_market': {
      const { MarketIntelligenceAnalyzer } = await import('@/services/analysis/MarketIntelligenceAnalyzer.js');
      const analyzer = new MarketIntelligenceAnalyzer();

      const context = {
        title: args.question,
        description: args.question,
        currentOdds: args.market_odds ? { yes: args.market_odds } : null,
      };

      const enriched = await analyzer.enrichContext(context);
      let aiResult = null;

      if (enriched.intelligenceData) {
        try {
          aiResult = await analyzer.forecastProbability(enriched);
        } catch {
          // AI synthesis optional — return web data even if LLM fails
        }
      }

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            question: args.question,
            market_odds: args.market_odds || null,
            web_intelligence: enriched.intelligenceData ? {
              sources: enriched.intelligenceData.topResults || [],
              deep_research: enriched.intelligenceData.deepResearch ? {
                title: enriched.intelligenceData.deepResearch.title,
                url: enriched.intelligenceData.deepResearch.url,
                charCount: enriched.intelligenceData.deepResearch.charCount,
              } : null,
              product_used: enriched.intelligenceData.deepResearchProduct || 'SERP API',
            } : { error: 'Bright Data not configured' },
            ai_forecast: aiResult ? {
              probability: aiResult.probability,
              confidence: aiResult.confidence,
              edge: aiResult.edge,
              reasoning: aiResult.reasoning,
            } : null,
            powered_by: 'Bright Data SERP API + Scraping Browser + Web Unlocker + AI synthesis',
          }, null, 2),
        }],
      };
    }

    case 'get_market_odds': {
      const { polymarketService } = await import('@/services/polymarketService.js');
      const { kalshiService } = await import('@/services/kalshiService.js');

      const results = { polymarket: [], kalshi: [] };
      const platform = args.platform || 'both';

      if (platform === 'polymarket' || platform === 'both') {
        try {
          const markets = await polymarketService.getAllMarkets();
          const filtered = (markets || [])
            .filter(m => (m.question || m.title || '').toLowerCase().includes(args.query.toLowerCase()))
            .slice(0, 5);
          results.polymarket = filtered.map(m => ({
            title: m.question || m.title,
            price_yes: m.outcomePrices?.[0] || m.yes_price,
            price_no: m.outcomePrices?.[1] || m.no_price,
            volume: m.volume,
            end_date: m.end_date_iso || m.endDate,
          }));
        } catch { /* polymarket unavailable */ }
      }

      if (platform === 'kalshi' || platform === 'both') {
        try {
          const markets = await kalshiService.getMarketsByCategory('all', 50);
          const filtered = (markets || [])
            .filter(m => (m.title || '').toLowerCase().includes(args.query.toLowerCase()))
            .slice(0, 5);
          results.kalshi = filtered.map(m => ({
            title: m.title,
            price_yes: m.yes_price || m.last_price,
            price_no: m.no_price,
            volume: m.volume,
            end_date: m.expiration_time,
          }));
        } catch { /* kalshi unavailable */ }
      }

      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            query: args.query,
            ...results,
            total_markets: results.polymarket.length + results.kalshi.length,
          }, null, 2),
        }],
      };
    }

    case 'edge_verdict': {
      const { getEdgePayload } = await import('@/services/edgeAggregator');
      const payload = await getEdgePayload();
      if (!payload?.configured) {
        return { content: [{ type: 'text', text: 'Social Edge data unavailable.' }], isError: true };
      }
      const q = String(args.asset || '').trim().toLowerCase();
      const assets = Object.values(payload.assets || {});
      const asset = assets.find((a) => {
        const sym = String(a?.symbol || '').toLowerCase();
        const name = String(a?.name || '').toLowerCase();
        return sym === q || name === q || sym.startsWith(q) || name.startsWith(q);
      });
      if (!asset) {
        return { content: [{ type: 'text', text: `No tracked asset matching "${args.asset}".` }], isError: true };
      }
      const verdict = (payload.verdicts || []).find((v) => v.assetId === asset.id) || null;
      // Track record: how often sealed verdicts proved directionally correct
      // over their 7D/30D windows — the trust context for the live call.
      let trackRecord = null;
      try {
        const { listEdgeVerdicts } = await import('@/services/db');
        const { summarizeVerdictTrackRecord } = await import('@/services/edgeVerdictTracker');
        trackRecord = summarizeVerdictTrackRecord(await listEdgeVerdicts(100));
      } catch { /* track record is additive — never break the verdict lookup */ }
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            asset: { id: asset.id, symbol: asset.symbol, name: asset.name },
            verdict,
            trackRecord,
            provider: payload.provider || 'centaur',
            generatedAt: payload.generatedAt,
            share_url: `${APP_URL}/edge?a=${encodeURIComponent(asset.symbol || asset.name)}`,
          }, null, 2),
        }],
      };
    }

    case 'edge_receipts': {
      const { getEdgePayload } = await import('@/services/edgeAggregator');
      const payload = await getEdgePayload();
      if (!payload?.configured) {
        return { content: [{ type: 'text', text: 'Social Edge data unavailable.' }], isError: true };
      }
      const q = String(args.asset || '').trim().toLowerCase();
      const assets = Object.values(payload.assets || {});
      const asset = assets.find((a) => {
        const sym = String(a?.symbol || '').toLowerCase();
        const name = String(a?.name || '').toLowerCase();
        return sym === q || name === q || sym.startsWith(q) || name.startsWith(q);
      });
      if (!asset) {
        return { content: [{ type: 'text', text: `No tracked asset matching "${args.asset}".` }], isError: true };
      }
      const limit = Math.min(12, Math.max(1, Number(args.limit) || 5));
      // Prefer the dedicated per-asset evidence fetch — the global feed
      // window often misses assets with sparse recent coverage.
      const { getAssetEvidence } = await import('@/services/edgeAggregator');
      const evidence = await getAssetEvidence(asset.id);
      const source = (evidence?.items?.length ? evidence.items : payload.feedByAsset?.[asset.id]) || [];
      const statsLookup = evidence?.items?.length ? evidence.traderStats : payload.traderStats;
      const items = source.slice(0, limit).map((item) => ({
        trader: item.trader?.name || item.trader?.handle || null,
        direction: item.direction || null,
        firstCall: item.firstCall || false,
        earlierCalls: item.earlierCalls ?? 0,
        text: item.text || null,
        sourceUrl: item.sourceUrl || null,
        postedAt: item.timeOfEvent || item.writtenAt || null,
        winRate30d: item.trader?.id != null ? statsLookup?.[item.trader.id]?.d30?.winRatePercentage ?? null : null,
      }));
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            asset: { id: asset.id, symbol: asset.symbol, name: asset.name },
            receipts: items,
            provider: payload.provider || 'centaur',
          }, null, 2),
        }],
      };
    }

    case 'edge_pod': {
      const { buildPod } = await import('@/services/edgePods');
      const ids = (args.trader_ids || args.traderIds || []).map(Number).filter(Number.isFinite);
      const result = await buildPod(ids);
      if (!result.configured) {
        return { content: [{ type: 'text', text: 'Trader pod data unavailable (provider not configured).' }], isError: true };
      }
      if (result.error) {
        return { content: [{ type: 'text', text: result.error }], isError: true };
      }
      const p = result.pod;
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            pod: {
              traderIds: p.traderIds,
              traders: p.traders,
              independence: p.independence,
              consensus: p.consensus,
              podStats: p.podStats,
              tape: (p.tape || []).slice(0, 15),
            },
            share_url: `${APP_URL}/edge/pod?ids=${p.traderIds.join(',')}`,
          }, null, 2),
        }],
      };
    }

    default:
      return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { method, params, id } = body;

    let result;

    switch (method) {
      case 'initialize':
        result = await handleInitialize();
        break;
      case 'tools/list':
        result = await handleToolsList();
        break;
      case 'tools/call':
        result = await handleToolCall(params.name, params.arguments || {});
        break;
      default:
        return Response.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Method not found: ${method}` },
        });
    }

    return Response.json({
      jsonrpc: '2.0',
      id,
      result,
    });
  } catch (err) {
    return Response.json({
      jsonrpc: '2.0',
      id: null,
      error: { code: -32603, message: err.message },
    }, { status: 500 });
  }
}

export async function GET() {
  return Response.json({
    name: 'fourcast-intelligence',
    version: '1.0.0',
    description: 'MCP Server for prediction market intelligence powered by Bright Data',
    protocol: 'MCP 2024-11-05',
    tools: TOOLS.map(t => ({ name: t.name, description: t.description })),
    bright_data_products: ['SERP API', 'Scraping Browser', 'Web Unlocker'],
    usage: 'POST JSON-RPC requests to this endpoint. Compatible with Claude, Cursor, LangChain, and CrewAI MCP clients.',
  });
}
