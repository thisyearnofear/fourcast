import { BRAND_HEX } from '@/constants/brandColors';
import { ImageResponse } from "@vercel/og";
import { promises as fs } from "fs";
import path from "path";

export const runtime = "nodejs";

// Design-system fonts for OG cards (Syne display + DM Sans body).
// Loaded from assets/fonts as static TTF weights; @vercel/og requires an
// explicit fonts array to override the system fallback.
let fontCache;
async function loadFonts() {
  if (!fontCache) {
    const dir = path.join(process.cwd(), "assets", "fonts");
    const [syneBold, dmSans, dmSansSemi] = await Promise.all([
      fs.readFile(path.join(dir, "Syne-Bold.ttf")),
      fs.readFile(path.join(dir, "DMSans-Regular.ttf")),
      fs.readFile(path.join(dir, "DMSans-SemiBold.ttf")),
    ]);
    fontCache = [
      { name: "Syne", data: syneBold, weight: 700, style: "normal" },
      { name: "DM Sans", data: dmSans, weight: 400, style: "normal" },
      { name: "DM Sans", data: dmSansSemi, weight: 600, style: "normal" },
    ];
  }
  return fontCache;
}

const OG_FONTS = "Syne, 'DM Sans', system-ui, sans-serif";

export async function GET(req) {
  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type");

  if (type === "landing") {
    return renderLandingOG();
  }

  if (type === "signal") {
    return renderSignalOG(searchParams);
  }

  if (type === "operator") {
    return renderOperatorOG(searchParams);
  }

  if (type === "route") {
    return renderRouteOG(searchParams);
  }

  if (type === "receipt") {
    return renderReceiptOG(searchParams);
  }

  if (type === "edge-receipt") {
    return renderEdgeReceiptOG(searchParams);
  }

  if (type === "edge-verdict") {
    return renderEdgeVerdictOG(searchParams);
  }

  if (type === "calibration") {
    return renderCalibrationOG(searchParams);
  }

  return renderWeatherOG(searchParams);
}

/** Shared ImageResponse options with design-system fonts loaded. */
async function ogOptions() {
  const fonts = await loadFonts();
  return { width: 1200, height: 630, fonts };
}

/**
 * OG card for generic platform routes (/api/og?type=route&name=markets).
 * One template; name key picks the eyebrow, headline, and supporting line.
 * Query params: name, title (override), line (override).
 */
const ROUTE_CARDS = {
  markets: {
    eyebrow: "MARKETS",
    headline: "Edge discovery, live",
    line: "Browse Polymarket and Kalshi markets, run AI analysis, and find mispricings before the crowd.",
  },
  signals: {
    eyebrow: "SIGNALS",
    headline: "Verified analysts, public track record",
    line: "Signal marketplace — the social acquisition layer where calls are sealed as on-chain receipts.",
  },
  diligence: {
    eyebrow: "POSITIONS",
    headline: "Auditable records + private settlement",
    line: "Decision receipts, track records, and private Canton settlement when discretion matters.",
  },
  positions: {
    eyebrow: "POSITIONS",
    headline: "Auditable records + private settlement",
    line: "Decision receipts, track records, and private Canton settlement when discretion matters.",
  },
  proof: {
    eyebrow: "PRIVATE",
    headline: "Stake and side hidden",
    line: "Same ledger, two views — Canton privacy check and atomic CBTC settlement receipts.",
  },
  labs: {
    eyebrow: "LABS",
    headline: "Execution tools",
    line: "Autopilot, Builder attribution, and Canton ops.",
  },
  canton: {
    eyebrow: "PRIVATE · DEVNET",
    headline: "Hidden-size positions on Canton",
    line: "Protocol privacy — not a UI filter. CBTC settlement is demonstrated on DevNet; mainnet remains ahead.",
  },
  status: {
    eyebrow: "STATUS",
    headline: "Live system health",
    line: "Provider uptime, latency, and operational status for the Fourcast platform.",
  },
  edge: {
    eyebrow: "SOCIAL EDGE · CENTAUR",
    headline: "Smart money vs the crowd",
    line: "Live positioning divergences, source-linked trader calls, and audited 1D/7D/30D track records.",
  },
};

async function renderRouteOG(searchParams) {
  const name = searchParams.get("name") || "markets";
  const cfg = ROUTE_CARDS[name] || ROUTE_CARDS.markets;
  const title = searchParams.get("title") || cfg.headline;
  const line = searchParams.get("line") || cfg.line;

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BRAND_HEX.paperDeep,
          color: BRAND_HEX.ink,
          fontFamily: OG_FONTS,
          position: "relative",
          overflow: "hidden",
          padding: "64px",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 85% 10%, rgba(99,240,168,0.18), transparent 40%), radial-gradient(circle at 10% 90%, rgba(59,130,246,0.10), transparent 40%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", gap: "12px", position: "relative", zIndex: 1 }}>
          <div style={{ fontSize: "24px", color: "rgba(255,255,255,0.7)" }}>fourcast</div>
          <div
            style={{
              fontSize: "12px",
              padding: "6px 12px",
              borderRadius: "999px",
              background: "rgba(99,240,168,0.15)",
              color: BRAND_HEX.accent,
              border: "1px solid rgba(99,240,168,0.3)",
              textTransform: "uppercase",
              letterSpacing: "0.12em",
              fontFamily: "'DM Sans', system-ui",
              fontWeight: 600,
            }}
          >
            {cfg.eyebrow}
          </div>
        </div>

        <div
          style={{
            marginTop: "auto",
            position: "relative",
            zIndex: 1,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              fontSize: "64px",
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: "-0.02em",
              fontFamily: "Syne, 'DM Sans', system-ui",
              maxWidth: "860px",
              color: BRAND_HEX.ink,
            }}
          >
            {title.length > 80 ? title.substring(0, 80) + "…" : title}
          </div>
          <div
            style={{
              marginTop: "20px",
              fontSize: "24px",
              lineHeight: 1.4,
              color: "rgba(255,255,255,0.62)",
              maxWidth: "820px",
              fontFamily: "'DM Sans', system-ui",
            }}
          >
            {line.length > 160 ? line.substring(0, 160) + "…" : line}
          </div>
          <div
            style={{
              marginTop: "36px",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              color: BRAND_HEX.accent,
              fontSize: "18px",
              fontFamily: "'DM Sans', system-ui",
            }}
          >
            <span>Open Fourcast</span>
            <span aria-hidden="true">→</span>
          </div>
        </div>
      </div>
    ),
    await ogOptions()
  );
}

/**
 * OG card for a sealed decision receipt (/api/og?type=receipt).
 * The share target for /world-cup?fixture=<id> deep links — the artifact a
 * prospect posts when the proof chain is the point.
 * Query params: home, away, score, verdict, hash, stage.
 */
const RECEIPT_VERDICT_STYLES = {
  ALLOCATE: { color: BRAND_HEX.accent, border: "rgba(99,240,168,0.4)", bg: "rgba(99,240,168,0.12)" },
  PASS: { color: BRAND_HEX.sealed, border: "rgba(247,193,95,0.4)", bg: "rgba(247,193,95,0.10)" },
  REVIEW: { color: BRAND_HEX.review, border: "rgba(185,170,248,0.4)", bg: "rgba(185,170,248,0.10)" },
};

async function renderReceiptOG(searchParams) {
  const home = searchParams.get("home") || "Home";
  const away = searchParams.get("away") || "Away";
  const score = searchParams.get("score");
  const verdict = (searchParams.get("verdict") || "").toUpperCase();
  const hash = searchParams.get("hash");
  const stage = searchParams.get("stage") || "Sealed receipt";
  const verdictStyle = RECEIPT_VERDICT_STYLES[verdict] || RECEIPT_VERDICT_STYLES.REVIEW;
  const hashDisplay = hash ? (hash.length > 24 ? `${hash.slice(0, 12)}…${hash.slice(-8)}` : hash) : null;

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BRAND_HEX.paperDeep,
          color: BRAND_HEX.ink,
          fontFamily: OG_FONTS,
          position: "relative",
          overflow: "hidden",
          padding: "48px 56px",
        }}
      >
        {/* Atmosphere — emerald radial + hairline grid (the flight-recorder field) */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 88% 8%, rgba(99,240,168,0.18), transparent 38%), radial-gradient(circle at 8% 92%, rgba(247,193,95,0.08), transparent 36%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        {/* Top accent rule — emerald, the verification color */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            height: "4px",
            width: "100%",
            background: "linear-gradient(90deg, #10b981, #34d399, #6ee7b7)",
          }}
        />

        {/* Header — brand + the hero stamp */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", position: "relative", zIndex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "24px", color: "rgba(255,255,255,0.7)", fontFamily: "Syne, 'DM Sans', system-ui", fontWeight: 700 }}>fourcast</span>
            <span
              style={{
                fontSize: "11px",
                padding: "5px 11px",
                background: "rgba(99,240,168,0.12)",
                color: BRAND_HEX.accent,
                border: "1px solid rgba(99,240,168,0.3)",
                textTransform: "uppercase",
                letterSpacing: "0.14em",
                fontFamily: "'DM Sans', system-ui",
                fontWeight: 600,
              }}
            >
              Decision receipt
            </span>
          </div>
          {/* The hero stamp — SEALED BEFORE OUTCOME. This is the claim no competitor can make. */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "8px 14px",
              border: "1.5px solid rgba(247,193,95,0.5)",
              background: "rgba(247,193,95,0.08)",
            }}
          >
            <div
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                background: BRAND_HEX.sealed,
                boxShadow: "0 0 8px rgba(247,193,95,0.6)",
              }}
            />
            <span
              style={{
                fontSize: "12px",
                color: BRAND_HEX.sealed,
                fontFamily: "'DM Sans', system-ui",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.16em",
              }}
            >
              Sealed before outcome
            </span>
          </div>
        </div>

        {/* Fixture — the slip headline */}
        <div style={{ marginTop: "40px", position: "relative", zIndex: 1, display: "flex", flexDirection: "column" }}>
          <div
            style={{
              fontSize: "13px",
              color: "rgba(255,255,255,0.4)",
              textTransform: "uppercase",
              letterSpacing: "0.16em",
              fontFamily: "'DM Sans', system-ui",
              fontWeight: 600,
            }}
          >
            {stage}
          </div>
          <div
            style={{
              marginTop: "10px",
              fontSize: "64px",
              fontWeight: 700,
              lineHeight: 1.02,
              letterSpacing: "-0.02em",
              fontFamily: "Syne, 'DM Sans', system-ui",
              color: BRAND_HEX.ink,
              display: "flex",
              alignItems: "baseline",
              gap: "18px",
              flexWrap: "wrap",
            }}
          >
            <span>{home}</span>
            <span style={{ color: "rgba(255,255,255,0.3)", fontSize: "40px", fontWeight: 400 }}>v</span>
            <span>{away}</span>
            {score && (
              <span style={{ color: BRAND_HEX.accent, fontSize: "40px", fontFamily: "'DM Sans', system-ui", fontWeight: 600 }}>
                {score}
              </span>
            )}
          </div>
        </div>

        {/* Verdict stamp + the proof chain one-liner */}
        <div style={{ marginTop: "24px", display: "flex", alignItems: "center", gap: "14px", position: "relative", zIndex: 1 }}>
          {verdict && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "7px 13px",
                border: `1.5px solid ${verdictStyle.border}`,
                background: verdictStyle.bg,
              }}
            >
              <div style={{ width: "7px", height: "7px", borderRadius: "50%", background: verdictStyle.color }} />
              <span
                style={{
                  fontSize: "13px",
                  color: verdictStyle.color,
                  fontFamily: "'DM Sans', system-ui",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.14em",
                }}
              >
                {verdict}
              </span>
            </div>
          )}
          <span
            style={{
              fontSize: "15px",
              color: "rgba(255,255,255,0.5)",
              fontFamily: "'DM Sans', system-ui",
            }}
          >
            Mandate → Decision → SHA-256 → TxLINE proof
          </span>
        </div>

        {/* The hash block — the cryptographic fingerprint, front and center */}
        {hashDisplay && (
          <div
            style={{
              marginTop: "auto",
              padding: "18px 20px",
              border: "1px solid rgba(247,193,95,0.25)",
              background: "rgba(247,193,95,0.04)",
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              position: "relative",
              zIndex: 1,
            }}
          >
            <span
              style={{
                fontSize: "10px",
                color: "rgba(247,193,95,0.7)",
                fontFamily: "'DM Sans', system-ui",
                textTransform: "uppercase",
                letterSpacing: "0.16em",
                fontWeight: 600,
              }}
            >
              SHA-256 receipt · tamper-proof
            </span>
            <span
              style={{
                fontSize: "18px",
                color: "rgba(255,255,255,0.85)",
                fontFamily: "monospace",
                letterSpacing: "0.04em",
              }}
            >
              {hashDisplay}
            </span>
          </div>
        )}

        {/* Footer — the distribution CTA */}
        <div
          style={{
            marginTop: "20px",
            paddingTop: "18px",
            borderTop: "1px solid rgba(255,255,255,0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "relative",
            zIndex: 1,
          }}
        >
          <span style={{ fontSize: "14px", color: "rgba(255,255,255,0.4)", fontFamily: "'DM Sans', system-ui" }}>
            Public · verifiable on-chain · no trust required
          </span>
          <span style={{ fontSize: "17px", color: BRAND_HEX.accent, fontFamily: "'DM Sans', system-ui", fontWeight: 600 }}>
            Audit the proof chain →
          </span>
        </div>
      </div>
    ),
    await ogOptions()
  );
}

/**
 * OG card for the Fourcast landing page
 */
async function renderLandingOG() {
  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          backgroundColor: BRAND_HEX.paperDeep,
          color: BRAND_HEX.ink,
          fontFamily: OG_FONTS,
          position: "relative",
          overflow: "hidden",
          padding: "54px",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 30% 0%, rgba(99,240,168,0.32), transparent 34%), linear-gradient(135deg, rgba(255,255,255,0.08), transparent 30%, rgba(247,193,95,0.12) 78%, transparent)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.05) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />

        <div style={{ display: "flex", width: "100%", gap: "42px", position: "relative", zIndex: 1 }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "32px" }}>
                <div
                  style={{
                    height: "42px",
                    width: "42px",
                    borderRadius: "12px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "rgba(255,255,255,0.1)",
                    border: "1px solid rgba(255,255,255,0.16)",
                    fontSize: "22px",
                  }}
                >
                  ◆
                </div>
                <div style={{ fontSize: "24px", fontWeight: 700 }}>Fourcast</div>
              </div>
              <div style={{ color: BRAND_HEX.accent, fontSize: "13px", fontWeight: 800, letterSpacing: "0.18em" }}>
                EVIDENCE &amp; SETTLEMENT
              </div>
              <div style={{ marginTop: "18px", fontSize: "58px", fontWeight: 760, lineHeight: 0.98, letterSpacing: "-0.04em", maxWidth: "620px" }}>
                Every prediction deserves a proof trail.
              </div>
              <div style={{ marginTop: "24px", fontSize: "24px", lineHeight: 1.35, color: "rgba(255,255,255,0.66)", maxWidth: "620px" }}>
                Market evidence becomes sealed decisions, verifiable outcomes, and private settlement when discretion matters.
              </div>
            </div>
            <div style={{ display: "flex", gap: "14px", color: "rgba(255,255,255,0.52)", fontSize: "18px" }}>
              <span>Evidence</span>
              <span>→</span>
              <span>Seal</span>
              <span>→</span>
              <span>Verify</span>
              <span>→</span>
              <span>Settle</span>
            </div>
          </div>

          <div
            style={{
              width: "430px",
              borderRadius: "26px",
              border: "1px solid rgba(255,255,255,0.14)",
              background: "rgba(13,18,22,0.92)",
              boxShadow: "0 30px 80px rgba(0,0,0,0.42)",
              padding: "22px",
              display: "flex",
              flexDirection: "column",
              gap: "18px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <div style={{ color: BRAND_HEX.accent, fontSize: "13px", fontWeight: 800, letterSpacing: "0.18em" }}>
                  DECISION PROOF
                </div>
                <div style={{ marginTop: "8px", fontSize: "21px", fontWeight: 650, lineHeight: 1.18 }}>
                  Evidence bound. Outcome ready.
                </div>
              </div>
              <div
                style={{
                  borderRadius: "999px",
                  padding: "8px 12px",
                  background: "rgba(99,240,168,0.14)",
                  border: "1px solid rgba(110,231,183,0.3)",
                  color: BRAND_HEX.accent,
                  fontSize: "13px",
                  fontWeight: 800,
                }}
              >
                SEALED BEFORE OUTCOME
              </div>
            </div>

            <div style={{ display: "flex", gap: "12px" }}>
              {[
                ["Evidence", "BOUND"],
                ["Decision", "SEALED"],
                ["Outcome", "READY"],
              ].map(([label, value]) => (
                <div
                  key={label}
                  style={{
                    flex: 1,
                    borderRadius: "16px",
                    border: "1px solid rgba(255,255,255,0.1)",
                    background: "rgba(255,255,255,0.055)",
                    padding: "16px",
                  }}
                >
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: "12px", textTransform: "uppercase" }}>{label}</div>
                  <div style={{ marginTop: "10px", fontSize: "24px", fontWeight: 760, color: label === "Outcome" ? BRAND_HEX.accent : BRAND_HEX.ink }}>
                    {value}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ borderRadius: "16px", background: "rgba(0,0,0,0.26)", border: "1px solid rgba(255,255,255,0.1)", padding: "18px" }}>
              {["Market + oracle inputs", "Policy-bound decision", "Public proof / private settlement"].map((item, index) => (
                <div key={item} style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: index === 0 ? 0 : "14px" }}>
                  <div style={{ height: "9px", width: "9px", borderRadius: "99px", background: [BRAND_HEX.evidence, BRAND_HEX.accent, BRAND_HEX.sealed][index] }} />
                  <div style={{ fontSize: "17px", color: "rgba(255,255,255,0.78)" }}>{item}</div>
                </div>
              ))}
            </div>

            <div style={{ borderRadius: "16px", background: "rgba(6,182,212,0.12)", border: "1px solid rgba(103,232,249,0.26)", padding: "18px" }}>
              <div style={{ fontSize: "17px", color: BRAND_HEX.evidence, fontWeight: 700 }}>Evidence → decision → resolution</div>
              <div style={{ marginTop: "6px", fontSize: "14px", color: "rgba(207,250,254,0.62)" }}>
                Receipt · outcome attestation · public proof or private settlement
              </div>
            </div>
          </div>
        </div>
      </div>
    ),
    await ogOptions()
  );
}

/**
 * OG card for per-operator Track Record URLs (/agent/[operatorId]).
 * The viral distribution surface per GTM §1 — "the OG share card on
 * Warpcast / X is our growth channel." Shows the operator's display name,
 * mandate knobs, and track record stats so a prospect seeing the card on
 * Warpcast/X immediately knows what they'd get by clicking.
 *
 * Query params:
 *   name        — operator display name (optional)
 *   total       — total forecasts
 *   resolved    — resolved forecasts
 *   brier       — avg Brier score (optional, formatted)
 *   minEdge     — mandate min edge (0-1, optional)
 *   maxAlloc    — mandate max allocation (0-1, optional)
 *   maxLoss     — mandate tail-loss limit (0-1, optional)
 *   simRuns     — mandate Monte Carlo paths (optional)
 */
async function renderOperatorOG(searchParams) {
  const name = searchParams.get("name") || "Operator";
  const total = searchParams.get("total") || "0";
  const resolved = searchParams.get("resolved") || "0";
  const brier = searchParams.get("brier");
  const minEdge = searchParams.get("minEdge");
  const maxAlloc = searchParams.get("maxAlloc");
  const maxLoss = searchParams.get("maxLoss");
  const simRuns = searchParams.get("simRuns");

  const hasMandate = minEdge || maxAlloc || maxLoss;

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BRAND_HEX.paperDeep,
          color: BRAND_HEX.ink,
          fontFamily: OG_FONTS,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />
        <div
          style={{
            height: "4px",
            width: "100%",
            background: "linear-gradient(90deg, #10b981, #34d399, #6ee7b7)",
          }}
        />

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            padding: "48px 56px",
            position: "relative",
            zIndex: 1,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "auto" }}>
            <span style={{ fontSize: "28px", opacity: 0.5 }}>fourcast</span>
            <span
              style={{
                fontSize: "14px",
                padding: "6px 14px",
                borderRadius: "999px",
                background: "rgba(99,240,168,0.15)",
                color: BRAND_HEX.accent,
                border: "1px solid rgba(99,240,168,0.3)",
              }}
            >
              Track Record
            </span>
          </div>

          <div
            style={{
              fontSize: "52px",
              fontWeight: 700,
              lineHeight: 1.1,
              marginTop: "24px",
              marginBottom: "12px",
              color: BRAND_HEX.ink,
              letterSpacing: "-0.02em",
            }}
          >
            {name.length > 40 ? name.substring(0, 40) + "..." : name}
          </div>
          <div
            style={{
              fontSize: "22px",
              color: "rgba(255,255,255,0.55)",
              marginBottom: "36px",
              maxWidth: "800px",
            }}
          >
            Mandate-bound track record — every number from sealed decision receipts.
          </div>

          <div style={{ display: "flex", gap: "20px", marginBottom: hasMandate ? "28px" : "0" }}>
            {[
              { label: "Forecasts", value: total },
              { label: "Resolved", value: resolved },
              { label: "Avg Brier", value: brier || "—" },
            ].map((stat) => (
              <div
                key={stat.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  padding: "18px 24px",
                  borderRadius: "12px",
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  minWidth: "140px",
                }}
              >
                <span
                  style={{
                    fontSize: "12px",
                    color: BRAND_HEX.inkMuted,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                  }}
                >
                  {stat.label}
                </span>
                <span style={{ fontSize: "32px", fontWeight: 700, color: BRAND_HEX.ink }}>
                  {stat.value}
                </span>
              </div>
            ))}
          </div>

          {hasMandate && (
            <div
              style={{
                display: "flex",
                gap: "16px",
                padding: "20px 24px",
                borderRadius: "12px",
                background: "rgba(99,240,168,0.06)",
                border: "1px solid rgba(99,240,168,0.15)",
              }}
            >
              <span
                style={{
                  fontSize: "12px",
                  color: BRAND_HEX.accent,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  fontWeight: 700,
                }}
              >
                Mandate
              </span>
              {minEdge && (
                <span style={{ fontSize: "16px", color: "rgba(255,255,255,0.75)" }}>
                  min edge {(parseFloat(minEdge) * 100).toFixed(0)}%
                </span>
              )}
              {maxAlloc && (
                <span style={{ fontSize: "16px", color: "rgba(255,255,255,0.75)" }}>
                  max alloc {(parseFloat(maxAlloc) * 100).toFixed(1)}%
                </span>
              )}
              {maxLoss && (
                <span style={{ fontSize: "16px", color: "rgba(255,255,255,0.75)" }}>
                  loss limit {(parseFloat(maxLoss) * 100).toFixed(0)}%
                </span>
              )}
              {simRuns && (
                <span style={{ fontSize: "16px", color: "rgba(255,255,255,0.75)" }}>
                  {parseInt(simRuns).toLocaleString()} paths
                </span>
              )}
            </div>
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: "auto",
              paddingTop: "24px",
              borderTop: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <span style={{ fontSize: "14px", color: "rgba(255,255,255,0.4)" }}>
              Public · verifiable on-chain
            </span>
            <span style={{ fontSize: "18px", color: BRAND_HEX.accent, fontWeight: 500 }}>
              View track record →
            </span>
          </div>
        </div>
      </div>
    ),
    await ogOptions()
  );
}
/**
 * OG card for the calibration curve (/api/og?type=calibration) — Telegraph P5's
 * shareable surface, and the card the blog post embeds.
 *
 * The numbers arrive as query params, exactly as every other card here works:
 * the caller reads `/api/agent/calibration` (schema `calibration/v2`) and passes
 * what it got. A card that fetched the API itself would still be a copy of the
 * same numbers, and would add a failure mode instead of evidence.
 *
 * `buckets` uses the same field syntax the memory layer writes
 * (`LOW:0.410/MED:0.580/HIGH:0.790`), so the card, the memory text and the curve
 * are three renderings of one shape rather than three dialects.
 *
 * A missing metric renders `NA`, never `0` — an absent sample size read as zero
 * is the bug that made every calibration bucket plot at hit rate 0.
 *
 * Query params: resolved, brier, logloss, buckets, source, schema.
 */
const CALIBRATION_BUCKETS = {
  LOW: { color: BRAND_HEX.review, label: "LOW" },
  MED: { color: BRAND_HEX.sealed, label: "MED" },
  MEDIUM: { color: BRAND_HEX.sealed, label: "MED" },
  HIGH: { color: BRAND_HEX.accent, label: "HIGH" },
};

/** Ideal-diagonal rate for a bucket label — where a calibrated agent should land. */
const CALIBRATION_IDEAL = { LOW: 0.25, MED: 0.625, MEDIUM: 0.625, HIGH: 0.875 };

function calibrationMetric(value, digits = 4) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : "NA";
}

function parseBucketField(raw) {
  if (!raw) return [];
  return String(raw)
    .split("/")
    .map((part) => part.split(":"))
    .filter(([label, rate]) => label && CALIBRATION_BUCKETS[label.toUpperCase()])
    .map(([label, rate]) => {
      const key = label.toUpperCase();
      const hit = Number(rate);
      return {
        label: CALIBRATION_BUCKETS[key].label,
        color: CALIBRATION_BUCKETS[key].color,
        hit: Number.isFinite(hit) ? hit : null,
        ideal: CALIBRATION_IDEAL[key],
      };
    });
}

async function renderCalibrationOG(searchParams) {
  const resolved = searchParams.get("resolved");
  const brier = searchParams.get("brier");
  const logloss = searchParams.get("logloss");
  const source = searchParams.get("source") || "db:agent_forecasts";
  const schema = searchParams.get("schema") || "calibration/v2";
  const buckets = parseBucketField(searchParams.get("buckets"));
  const hasSample = resolved !== null && String(resolved).trim() !== "";

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BRAND_HEX.paperDeep,
          color: BRAND_HEX.ink,
          fontFamily: OG_FONTS,
          position: "relative",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />
        <div
          style={{
            height: "4px",
            width: "100%",
            background: "linear-gradient(90deg, #6366f1, #f59e0b, #10b981)",
          }}
        />

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            padding: "48px 56px",
            position: "relative",
            zIndex: 1,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "28px", opacity: 0.5 }}>fourcast</span>
            <span
              style={{
                fontSize: "14px",
                padding: "6px 14px",
                background: "rgba(99,240,168,0.15)",
                color: BRAND_HEX.accent,
                border: "1px solid rgba(99,240,168,0.3)",
                textTransform: "uppercase",
                letterSpacing: "0.12em",
                fontWeight: 600,
              }}
            >
              Calibration
            </span>
            <span style={{ fontSize: "14px", color: "rgba(255,255,255,0.4)", fontFamily: "monospace" }}>{schema}</span>
          </div>

          <div
            style={{
              fontSize: "50px",
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.02em",
              marginTop: "32px",
              maxWidth: "1000px",
            }}
          >
            {hasSample
              ? `${resolved} settled forecasts. Here is how wrong we were.`
              : "No settled forecasts yet — the curve is empty until it is not."}
          </div>

          <div style={{ display: "flex", gap: "20px", marginTop: "28px" }}>
            {[
              { label: "Resolved", value: hasSample ? String(resolved) : "NA" },
              { label: "Avg Brier", value: calibrationMetric(brier) },
              { label: "Avg log-loss", value: calibrationMetric(logloss) },
            ].map((stat) => (
              <div
                key={stat.label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  padding: "16px 22px",
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  minWidth: "180px",
                }}
              >
                <span style={{ fontSize: "12px", color: BRAND_HEX.inkMuted, textTransform: "uppercase", letterSpacing: "0.08em", fontWeight: 700 }}>
                  {stat.label}
                </span>
                <span style={{ fontSize: "32px", fontWeight: 700, fontFamily: "monospace" }}>{stat.value}</span>
              </div>
            ))}
          </div>

          {buckets.length > 0 && (
            <div
              style={{
                display: "flex",
                gap: "18px",
                marginTop: "30px",
                padding: "20px 22px",
                background: "rgba(255,255,255,0.02)",
                border: "1px solid rgba(255,255,255,0.07)",
              }}
            >
              {buckets.map((bucket) => (
                <div key={bucket.label} style={{ display: "flex", flexDirection: "column", gap: "8px", flex: 1 }}>
                  <span style={{ fontSize: "12px", color: bucket.color, textTransform: "uppercase", letterSpacing: "0.1em", fontWeight: 700 }}>
                    {bucket.label}
                  </span>
                  <span style={{ fontSize: "26px", fontWeight: 700, fontFamily: "monospace" }}>
                    {bucket.hit === null ? "NA" : (bucket.hit * 100).toFixed(1) + "%"}
                  </span>
                  <div style={{ height: "6px", width: "100%", background: "rgba(255,255,255,0.07)", display: "flex" }}>
                    <div style={{ height: "100%", width: `${Math.min(100, (bucket.hit ?? 0) * 100)}%`, background: bucket.color }} />
                  </div>
                  <span style={{ fontSize: "12px", color: "rgba(255,255,255,0.35)", fontFamily: "monospace" }}>
                    ideal {(bucket.ideal * 100).toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: "auto",
              paddingTop: "22px",
              borderTop: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <span style={{ fontSize: "14px", color: "rgba(255,255,255,0.4)", fontFamily: "monospace" }}>
              source: {source}
            </span>
            <span style={{ fontSize: "17px", color: BRAND_HEX.accent, fontWeight: 600 }}>
              Position size is derived from this curve →
            </span>
          </div>
        </div>
      </div>
    ),
    await ogOptions()
  );
}
/**
 * OG card for weather-based pages (existing functionality)
 */
async function renderWeatherOG(searchParams) {
  const title = searchParams.get("title");
  const temp = searchParams.get("temp");
  const condition = searchParams.get("condition");
  const location = searchParams.get("location");

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#1f2937",
          color: BRAND_HEX.ink,
          padding: "40px",
          fontFamily: OG_FONTS,
        }}
      >
        <div style={{ fontSize: "32px", opacity: 0.6, marginBottom: "20px" }}>
          fourcast 🌤️
        </div>
        {title ? (
          <h1
            style={{
              fontSize: "48px",
              fontWeight: 300,
              textAlign: "center",
              maxWidth: "1000px",
              lineHeight: 1.2,
            }}
          >
            {title.substring(0, 80)}
          </h1>
        ) : (
          <>
            <h1 style={{ fontSize: "80px", fontWeight: 300 }}>{location}</h1>
            <h2 style={{ fontSize: "120px", fontWeight: 200 }}>{temp}°</h2>
            <p style={{ fontSize: "40px", opacity: 0.7 }}>{condition}</p>
          </>
        )}
      </div>
    ),
    await ogOptions()
  );
}

/**
 * OG card for prediction signals
 * Renders market title, confidence, edge, author, and Fourcast branding
 */
async function renderSignalOG(searchParams) {
  const title = searchParams.get("title") || "Prediction Signal";
  const confidence = (searchParams.get("confidence") || "LOW").toUpperCase();
  const edge = searchParams.get("edge");
  const probability = searchParams.get("probability");
  const author = searchParams.get("author") || "";
  const venue = searchParams.get("venue") || "";

  // Confidence colors
  const confidenceColors = {
    HIGH: { bg: "#065f46", text: BRAND_HEX.accent, border: BRAND_HEX.accent },
    MEDIUM: { bg: "#78350f", text: BRAND_HEX.sealed, border: BRAND_HEX.sealed },
    LOW: { bg: "#451a03", text: "#fb923c", border: "#f97316" },
    DEFAULT: { bg: "#1e293b", text: BRAND_HEX.inkMuted, border: "#475569" },
  };
  const cc = confidenceColors[confidence] || confidenceColors.DEFAULT;

  // Edge display
  const edgeValue = edge ? parseFloat(edge) : null;
  const edgeColor = edgeValue !== null && edgeValue > 0 ? BRAND_HEX.accent : edgeValue !== null && edgeValue < 0 ? BRAND_HEX.breach : BRAND_HEX.inkMuted;
  const edgeLabel = edgeValue !== null ? `${edgeValue > 0 ? "+" : ""}${(edgeValue * 100).toFixed(1)}%` : null;

  // Probability display
  const probValue = probability ? parseFloat(probability) : null;

  // Author display
  const authorDisplay = author
    ? `${author.substring(0, 6)}...${author.substring(author.length - 4)}`
    : null;

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BRAND_HEX.paperDeep,
          color: BRAND_HEX.ink,
          fontFamily: OG_FONTS,
          position: "relative",
          overflow: "hidden",
        }}
      >
        {/* Subtle grid pattern background */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundImage:
              "linear-gradient(rgba(255,255,255,0.02) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.02) 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        />

        {/* Gradient accent line at top */}
        <div
          style={{
            height: "4px",
            width: "100%",
            background: "linear-gradient(90deg, #3b82f6, #8b5cf6, #ec4899)",
          }}
        />

        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            padding: "48px 56px",
            position: "relative",
            zIndex: 1,
          }}
        >
          {/* Header: Brand */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              marginBottom: "auto",
            }}
          >
            <span style={{ fontSize: "28px", opacity: 0.5 }}>fourcast</span>
            <span
              style={{
                fontSize: "14px",
                padding: "6px 14px",
                borderRadius: "999px",
                background: "rgba(59, 130, 246, 0.15)",
                color: "#93c5fd",
                border: "1px solid rgba(59, 130, 246, 0.3)",
              }}
            >
              Signal
            </span>
            {venue && (
              <span
                style={{
                  fontSize: "14px",
                  padding: "6px 14px",
                  borderRadius: "999px",
                  background: "rgba(255,255,255,0.05)",
                  color: BRAND_HEX.inkMuted,
                  border: "1px solid rgba(255,255,255,0.1)",
                }}
              >
                {venue}
              </span>
            )}
          </div>

          {/* Market Title */}
          <div
            style={{
              fontSize: "40px",
              fontWeight: 300,
              lineHeight: 1.3,
              maxWidth: "900px",
              marginTop: "24px",
              marginBottom: "32px",
              color: BRAND_HEX.ink,
            }}
          >
            {title.length > 100 ? title.substring(0, 100) + "..." : title}
          </div>

          {/* Stats Row */}
          <div style={{ display: "flex", gap: "24px", alignItems: "center" }}>
            {/* Confidence Badge */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "4px",
                padding: "16px 24px",
                borderRadius: "12px",
                background: cc.bg,
                border: `1px solid ${cc.border}`,
              }}
            >
              <span style={{ fontSize: "12px", color: cc.text, opacity: 0.7, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                Confidence
              </span>
              <span style={{ fontSize: "28px", fontWeight: 700, color: cc.text }}>
                {confidence}
              </span>
            </div>

            {/* Edge */}
            {edgeLabel && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  padding: "16px 24px",
                  borderRadius: "12px",
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <span style={{ fontSize: "12px", color: BRAND_HEX.inkMuted, opacity: 0.7, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Edge
                </span>
                <span style={{ fontSize: "28px", fontWeight: 700, color: edgeColor }}>
                  {edgeLabel}
                </span>
              </div>
            )}

            {/* Probability */}
            {probValue !== null && (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  padding: "16px 24px",
                  borderRadius: "12px",
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.06)",
                }}
              >
                <span style={{ fontSize: "12px", color: BRAND_HEX.inkMuted, opacity: 0.7, textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  AI Probability
                </span>
                <span style={{ fontSize: "28px", fontWeight: 700, color: "#60a5fa" }}>
                  {(probValue * 100).toFixed(0)}%
                </span>
              </div>
            )}
          </div>

          {/* Footer: Author + CTA */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginTop: "auto",
              paddingTop: "24px",
              borderTop: "1px solid rgba(255,255,255,0.06)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              {authorDisplay && (
                <>
                  <div
                    style={{
                      width: "32px",
                      height: "32px",
                      borderRadius: "50%",
                      background: "linear-gradient(135deg, #3b82f6, #8b5cf6)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "14px",
                      fontWeight: 600,
                    }}
                  >
                    {author[0]?.toUpperCase() || "?"}
                  </div>
                  <span style={{ fontSize: "16px", color: BRAND_HEX.inkMuted }}>
                    {authorDisplay}
                  </span>
                </>
              )}
            </div>
            <span style={{ fontSize: "18px", color: "#60a5fa", fontWeight: 500 }}>
              Analyze on Fourcast →
            </span>
          </div>
        </div>
      </div>
    ),
    await ogOptions()
  );
}


async function renderEdgeReceiptOG(searchParams) {
  const trader = (searchParams.get("trader") || "Tracked trader").slice(0, 48);
  const asset = (searchParams.get("asset") || "MARKET").slice(0, 20);
  const dir = (searchParams.get("dir") || "").toUpperCase();
  const win = searchParams.get("win");
  const ret = searchParams.get("ret");
  const calls = searchParams.get("calls");
  const winLabel = (searchParams.get("window") || "30D").toUpperCase();
  const quote = (searchParams.get("quote") || "Source-linked position tracked via Centaur Position Intelligence.").slice(0, 180);

  const dirColor = dir === "LONG" ? BRAND_HEX.accent : dir === "SHORT" ? BRAND_HEX.breach : BRAND_HEX.inkMuted;
  const winNum = win != null && !Number.isNaN(Number(win)) ? Math.max(0, Math.min(100, Number(win))) : null;
  const winColor = winNum == null ? BRAND_HEX.inkMuted : winNum >= 50 ? BRAND_HEX.accent : winNum >= 40 ? BRAND_HEX.sealed : BRAND_HEX.breach;

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BRAND_HEX.paperDeep,
          color: BRAND_HEX.ink,
          fontFamily: OG_FONTS,
          position: "relative",
          padding: "56px 64px",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 86% 12%, rgba(99,240,168,0.16), transparent 42%), radial-gradient(circle at 12% 88%, rgba(253,116,102,0.10), transparent 42%)",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <span style={{ fontSize: "24px", fontWeight: 700, color: BRAND_HEX.ink }}>fourcast</span>
            <span
              style={{
                fontSize: "13px",
                padding: "5px 12px",
                border: "1px solid rgba(99,240,168,0.35)",
                background: "rgba(99,240,168,0.12)",
                color: BRAND_HEX.accent,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
              }}
            >
              SOCIAL EDGE RECEIPT
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ fontSize: "28px", fontWeight: 700, color: BRAND_HEX.ink }}>{asset}</span>
            {dir && (
              <span
                style={{
                  fontSize: "16px",
                  fontWeight: 700,
                  padding: "6px 14px",
                  border: `1px solid ${dirColor}`,
                  color: dirColor,
                  letterSpacing: "0.12em",
                }}
              >
                {dir}
              </span>
            )}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: "42px", position: "relative" }}>
          <div style={{ display: "flex", fontSize: "22px", color: BRAND_HEX.inkMuted, fontFamily: "'DM Sans', system-ui" }}>
            {trader}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: "18px",
              paddingLeft: "24px",
              borderLeft: `4px solid ${BRAND_HEX.accent}`,
              fontSize: "34px",
              lineHeight: 1.32,
              color: BRAND_HEX.ink,
              fontFamily: "'DM Sans', system-ui",
              maxWidth: "1020px",
            }}
          >
            {`“${quote}”`}
          </div>
        </div>

        <div
          style={{
            marginTop: "auto",
            paddingTop: "28px",
            borderTop: "1px solid rgba(242,238,227,0.14)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "36px" }}>
            {winNum != null && (
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "13px", color: BRAND_HEX.inkFaint, letterSpacing: "0.14em" }}>
                  {`AUDITED ${winLabel} WIN RATE`}
                </span>
                <span style={{ fontSize: "40px", fontWeight: 700, color: winColor, marginTop: "4px" }}>
                  {`${winNum.toFixed(0)}%`}
                </span>
              </div>
            )}
            {ret && (
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "13px", color: BRAND_HEX.inkFaint, letterSpacing: "0.14em" }}>
                  AVG RETURN
                </span>
                <span style={{ fontSize: "40px", fontWeight: 700, color: BRAND_HEX.ink, marginTop: "4px" }}>
                  {ret}
                </span>
              </div>
            )}
            {calls && (
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "13px", color: BRAND_HEX.inkFaint, letterSpacing: "0.14em" }}>
                  SCORED CALLS
                </span>
                <span style={{ fontSize: "40px", fontWeight: 700, color: BRAND_HEX.inkMuted, marginTop: "4px" }}>
                  {calls}
                </span>
              </div>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <span style={{ fontSize: "15px", color: BRAND_HEX.accent }}>fourcastapp.vercel.app/edge</span>
            <span style={{ fontSize: "13px", color: BRAND_HEX.inkFaint, marginTop: "4px" }}>
              Verified via @centaur_io Position Intelligence
            </span>
          </div>
        </div>
      </div>
    ),
    await ogOptions()
  );
}

/**
 * OG card for a shareable Social Edge verdict (/edge?a=<symbol>).
 * Query params: asset, side (long|short), label (STRONG|FOLLOW|NO EDGE),
 * score, confidence, driver, win.
 */
async function renderEdgeVerdictOG(searchParams) {
  const asset = (searchParams.get("asset") || "MARKET").slice(0, 20);
  const side = (searchParams.get("side") || "").toLowerCase();
  const label = (searchParams.get("label") || "NO EDGE").toUpperCase();
  const score = searchParams.get("score");
  const confidence = (searchParams.get("confidence") || "").toLowerCase();
  const driver = (searchParams.get("driver") || "Smart-money positioning vs the crowd, verified via Centaur.").slice(0, 140);
  const win = searchParams.get("win");

  const noEdge = label === "NO EDGE" || !side;
  const sideColor = side === "long" ? BRAND_HEX.accent : BRAND_HEX.breach;
  const headline = noEdge ? "NO EDGE" : `${label} ${side.toUpperCase()}`;
  const scoreNum = score != null && !Number.isNaN(Number(score)) ? Number(score) : null;
  const winNum = win != null && !Number.isNaN(Number(win)) ? Math.max(0, Math.min(100, Number(win))) : null;

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          backgroundColor: BRAND_HEX.paperDeep,
          color: BRAND_HEX.ink,
          fontFamily: OG_FONTS,
          position: "relative",
          padding: "56px 64px",
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: 0,
            background:
              "radial-gradient(circle at 86% 12%, rgba(99,240,168,0.16), transparent 42%), radial-gradient(circle at 12% 88%, rgba(253,116,102,0.10), transparent 42%)",
          }}
        />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", position: "relative" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <span style={{ fontSize: "24px", fontWeight: 700, color: BRAND_HEX.ink }}>fourcast</span>
            <span
              style={{
                fontSize: "13px",
                padding: "5px 12px",
                border: "1px solid rgba(99,240,168,0.35)",
                background: "rgba(99,240,168,0.12)",
                color: BRAND_HEX.accent,
                letterSpacing: "0.14em",
                textTransform: "uppercase",
              }}
            >
              SOCIAL EDGE VERDICT
            </span>
          </div>
          <span style={{ fontSize: "28px", fontWeight: 700, color: BRAND_HEX.ink }}>{asset}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: "36px", position: "relative" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "28px",
            }}
          >
            <span
              style={{
                fontSize: "88px",
                fontWeight: 700,
                lineHeight: 1,
                letterSpacing: "-0.02em",
                color: noEdge ? BRAND_HEX.inkMuted : sideColor,
              }}
            >
              {headline}
            </span>
            {scoreNum != null && (
              <span style={{ fontSize: "44px", fontWeight: 700, color: BRAND_HEX.inkMuted }}>
                {`${scoreNum > 0 ? "+" : ""}${scoreNum}`}
              </span>
            )}
          </div>
          <div
            style={{
              display: "flex",
              marginTop: "26px",
              paddingLeft: "24px",
              borderLeft: `4px solid ${noEdge ? BRAND_HEX.inkMuted : BRAND_HEX.accent}`,
              fontSize: "30px",
              lineHeight: 1.32,
              color: BRAND_HEX.ink,
              fontFamily: "'DM Sans', system-ui",
              maxWidth: "1040px",
            }}
          >
            {`“${driver}”`}
          </div>
          {confidence && (
            <div style={{ display: "flex", marginTop: "18px", fontSize: "16px", color: BRAND_HEX.inkFaint, letterSpacing: "0.14em", textTransform: "uppercase" }}>
              {`${confidence} confidence · live Centaur positioning`}
            </div>
          )}
        </div>

        <div
          style={{
            marginTop: "auto",
            paddingTop: "28px",
            borderTop: "1px solid rgba(242,238,227,0.14)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            position: "relative",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "36px" }}>
            {winNum != null && (
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: "13px", color: BRAND_HEX.inkFaint, letterSpacing: "0.14em" }}>
                  AVG 30D WIN RATE
                </span>
                <span style={{ fontSize: "40px", fontWeight: 700, color: BRAND_HEX.ink, marginTop: "4px" }}>
                  {`${winNum.toFixed(0)}%`}
                </span>
              </div>
            )}
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
            <span style={{ fontSize: "15px", color: BRAND_HEX.accent }}>fourcastapp.vercel.app/edge</span>
            <span style={{ fontSize: "13px", color: BRAND_HEX.inkFaint, marginTop: "4px" }}>
              Verified via @centaur_io Position Intelligence
            </span>
          </div>
        </div>
      </div>
    ),
    await ogOptions()
  );
}
