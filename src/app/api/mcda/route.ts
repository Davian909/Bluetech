import { NextRequest, NextResponse } from "next/server";
import { spawn } from "child_process";
import fs from "node:fs";
import path from "path";

import {
  PEMANFAATAN,
  CRITERIA_LABEL,
  getRenormalizedCritWeights,
  scoreDepthByApprovedClass,
  type CriterionId,
  type RealBathyCell,
} from "@/lib/analysis-engine";
import bundledBathySummary from "../../../../public/data/batimetri/bathy_summary.json";

export const runtime = "nodejs";
export const maxDuration = 60;

const CRIT_IDS: CriterionId[] = [
  "kedalaman",
  "kemiringan",
  "gelombang",
  "arus",
  "angin",
  "ekosistem",
  "jarakPantai",
  "jarakPelabuhan",
  "aksesJalan",
  "risikoBencana",
  "perubahanGarisPantai",
  "kesesuaianZona",
];

const REAL_INDICATORS: CriterionId[] = ["kedalaman", "kemiringan"];
const SIMULATED_INDICATORS: CriterionId[] = CRIT_IDS.filter((c) => !REAL_INDICATORS.includes(c));

function loadRealBathyCells(): RealBathyCell[] {
  try {
    const p = path.join(process.cwd(), "public", "data", "batimetri", "bathy_summary.json");
    const parsed = JSON.parse(fs.readFileSync(p, "utf8")) as { indicatorCells?: RealBathyCell[] };
    if (Array.isArray(parsed.indicatorCells) && parsed.indicatorCells.length > 0) {
      return parsed.indicatorCells;
    }
  } catch {}
  return ((bundledBathySummary as unknown as { indicatorCells?: RealBathyCell[] }).indicatorCells ?? []);
}

const bell = (v: number, lo: number, hi: number, ramp: number) => {
  if (v >= lo && v <= hi) return 100;
  if (v < lo) return Math.max(0, 100 - ((lo - v) / ramp) * 100);
  return Math.max(0, 100 - ((v - hi) / ramp) * 100);
};
const rampDown = (v: number, ideal: number, zeroAt: number) =>
  v <= ideal ? 100 : Math.max(0, 100 - ((v - ideal) / (zeroAt - ideal)) * 100);

/** Fallback Monte Carlo deterministik (identik secara matematis dengan python/mcda_engine.py)
 *  bila runtime host (mis. Windows tanpa python3 atau serverless Vercel) tidak memiliki Python+NumPy. */
function runTsMonteCarloFallback(payload: {
  critIds: CriterionId[];
  critLabels: Record<string, string>;
  weights: number[];
  X: number[][];
  jsScores: number[];
  threshold: { s1: number; s2: number; s3: number };
  nIter: number;
  sigma: number;
  seed: number;
  latlons: [number, number][];
}) {
  const { critIds, critLabels, X, jsScores, threshold: thr, nIter, sigma, seed, latlons } = payload;
  const wSum = payload.weights.reduce((a, b) => a + b, 0) || 1;
  const weights = payload.weights.map((w) => w / wSum);
  const nCells = X.length;
  const nCrit = critIds.length;

  // PRNG Mulberry32 + Box-Muller Gaussian
  let state = seed >>> 0;
  const rand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const randn = () => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    const u = Math.max(1e-12, rand());
    const v = rand();
    const mag = Math.sqrt(-2 * Math.log(u));
    spare = mag * Math.sin(2 * Math.PI * v);
    return mag * Math.cos(2 * Math.PI * v);
  };

  // Validasi silang skor
  const diffs: number[] = [];
  const jsClassCounts = { S1: 0, S2: 0, S3: 0, N: 0 };
  const classNames: ("S1" | "S2" | "S3" | "N")[] = ["S1", "S2", "S3", "N"];
  for (let i = 0; i < nCells; i++) {
    let s = 0;
    for (let k = 0; k < nCrit; k++) s += X[i][k] * weights[k];
    s = Math.max(0, Math.min(100, s));
    diffs.push(Math.abs(s - jsScores[i]));
    const cls = s >= thr.s1 ? 0 : s >= thr.s2 ? 1 : s >= thr.s3 ? 2 : 3;
    jsClassCounts[classNames[cls]]++;
  }

  const counts = [
    new Float32Array(nCells),
    new Float32Array(nCells),
    new Float32Array(nCells),
    new Float32Array(nCells),
  ];
  const iterMean = new Float64Array(nIter);
  const s1Share = new Float64Array(nIter);
  const pooledHist = new Array<number>(20).fill(0);

  for (let it = 0; it < nIter; it++) {
    let sumS = 0;
    let s1Cnt = 0;
    for (let i = 0; i < nCells; i++) {
      let s = 0;
      const row = X[i];
      for (let k = 0; k < nCrit; k++) {
        const noisy = Math.max(0, Math.min(100, row[k] + randn() * sigma));
        s += noisy * weights[k];
      }
      s = Math.max(0, Math.min(100, s));
      sumS += s;
      const cls = s >= thr.s1 ? 0 : s >= thr.s2 ? 1 : s >= thr.s3 ? 2 : 3;
      counts[cls][i]++;
      if (cls === 0) s1Cnt++;
      const bin = Math.min(19, Math.max(0, Math.floor(s / 5)));
      pooledHist[bin]++;
    }
    iterMean[it] = sumS / nCells;
    s1Share[it] = s1Cnt / nCells;
  }

  const meanOf = (arr: Float64Array) => {
    let s = 0;
    for (let i = 0; i < arr.length; i++) s += arr[i];
    return s / arr.length;
  };
  const stdOf = (arr: Float64Array, m: number) => {
    let s = 0;
    for (let i = 0; i < arr.length; i++) s += (arr[i] - m) ** 2;
    return Math.sqrt(s / Math.max(1, arr.length - 1));
  };

  const gMean = meanOf(iterMean);
  const gStd = stdOf(iterMean, gMean);
  const s1Mean = meanOf(s1Share);
  const s1Std = stdOf(s1Share, s1Mean);

  const stability = new Float64Array(nCells);
  const classProbMean = { S1: 0, S2: 0, S3: 0, N: 0 };
  for (let i = 0; i < nCells; i++) {
    const p0 = counts[0][i] / nIter;
    const p1 = counts[1][i] / nIter;
    const p2 = counts[2][i] / nIter;
    const p3 = counts[3][i] / nIter;
    stability[i] = Math.max(p0, p1, p2, p3);
    classProbMean.S1 += p0 / nCells;
    classProbMean.S2 += p1 / nCells;
    classProbMean.S3 += p2 / nCells;
    classProbMean.N += p3 / nCells;
  }

  // Sensitivitas per kriteria = std(X[:, k] * w[k])
  const sens = critIds.map((_, k) => {
    let m = 0;
    for (let i = 0; i < nCells; i++) m += X[i][k] * weights[k];
    m /= nCells;
    let v = 0;
    for (let i = 0; i < nCells; i++) v += (X[i][k] * weights[k] - m) ** 2;
    return Math.sqrt(v / nCells);
  });
  const maxSens = Math.max(...sens, 1e-9);
  const sensitivity = critIds
    .map((id, i) => ({
      id,
      label: critLabels[id],
      sens: sens[i],
      norm: (sens[i] / maxSens) * 100,
    }))
    .sort((a, b) => b.sens - a.sens);

  const unstableCells = Array.from({ length: nCells }, (_, i) => i)
    .sort((a, b) => stability[a] - stability[b])
    .slice(0, 8)
    .map((i) => ({
      stability: stability[i],
      probS1: counts[0][i] / nIter,
      probS2: counts[1][i] / nIter,
      probS3: counts[2][i] / nIter,
      probN: counts[3][i] / nIter,
      lat: latlons[i][0],
      lon: latlons[i][1],
    }));

  const meanDiff = diffs.reduce((a, b) => a + b, 0) / Math.max(1, diffs.length);
  const maxDiff = Math.max(...diffs, 0);

  return {
    engine: "TypeScript Monte Carlo (fallback host tanpa python3)",
    numpyVersion: null,
    nIter,
    nCells,
    nCrit,
    sigma,
    seed,
    agreement: {
      meanDiff,
      maxDiff,
      pctWithin1: (diffs.filter((d) => d <= 1).length / Math.max(1, diffs.length)) * 100,
    },
    jsClassCounts,
    global: {
      mean: gMean,
      std: gStd,
      ci95: (1.96 * gStd) / Math.sqrt(nIter),
      s1ShareMean: s1Mean,
      s1ShareStd: s1Std,
      hist: {
        bins: Array.from({ length: 21 }, (_, i) => i * 5),
        counts: pooledHist,
      },
    },
    classProbMean,
    stabilityMean: meanOf(stability),
    stabilityMin: Math.min(...stability),
    sensitivity,
    unstableCells,
    weightsNormalized: Object.fromEntries(critIds.map((c, i) => [c, +weights[i].toFixed(6)])),
    weightSum: +weights.reduce((a, b) => a + b, 0).toFixed(6),
    datum: "LLWS",
    dataProvenance: {
      real: REAL_INDICATORS,
      simulated: SIMULATED_INDICATORS,
    },
    demo: false,
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const configId: string = body.configId || "pariwisata";
    const mode: "pariwisata" | "mitigasi-bencana" =
      configId === "mitigasi-bencana" ? "mitigasi-bencana" : "pariwisata";
    const kedalamanMin: number =
      typeof body.kedalamanMin === "number" ? body.kedalamanMin : mode === "pariwisata" ? 1.5 : 0.5;
    const nIter: number = Math.min(5000, Math.max(500, Number(body.nIter) || 2000));

    const cfg = PEMANFAATAN.find((p) => p.id === configId) ?? PEMANFAATAN[0];
    const cells = loadRealBathyCells();
    if (cells.length === 0) {
      return NextResponse.json(
        { error: "Data batimetri nyata (bathy_summary.json) belum tersedia." },
        { status: 500 },
      );
    }

    const { critWeights } = getRenormalizedCritWeights(cfg);
    const weights = CRIT_IDS.map((c) => critWeights[c] ?? 0);
    const thr = cfg.threshold ?? { s1: 78, s2: 62, s3: 47 };

    // Bangun matriks skor kriteria pada 389 sel batimetri NYATA Kawasan Pantai Losari
    const rows: number[][] = [];
    const jsScores: number[] = [];
    const latlons: [number, number][] = [];

    for (const c of cells) {
      const baseDepthScore = scoreDepthByApprovedClass(c.depth, mode);
      const minFactor = c.depth < kedalamanMin * 0.6 ? 25 : c.depth < kedalamanMin ? 65 : 100;
      const sKedalaman = Math.round(0.75 * baseDepthScore + 0.25 * minFactor);
      const sKemiringan = mode === "pariwisata" ? rampDown(c.slope, 3, 12) : rampDown(c.slope, 2, 10);

      const distCoastKm = Math.max(0.02, (119.406 - c.lon) * 110.9);
      const distPierKm = Math.hypot((c.lat - -5.1376) * 110.57, (c.lon - 119.4044) * 110.9);
      const exposure = Math.max(0.2, Math.min(0.9, distCoastKm / 0.45));

      const feats = [
        sKedalaman,
        sKemiringan,
        mode === "pariwisata" ? Math.max(40, 92 - exposure * 32) : Math.min(95, 50 + exposure * 45),
        mode === "pariwisata" ? 78 : 68,
        mode === "pariwisata" ? Math.max(50, 88 - exposure * 22) : Math.min(92, 55 + exposure * 35),
        mode === "pariwisata" ? (c.depth >= 1 && c.depth <= 3.5 ? 76 : 58) : 65,
        bell(distCoastKm, 0.05, 0.35, 0.4),
        bell(distPierKm, 0.05, 0.5, 0.6),
        rampDown(distPierKm, 0.3, 1.5),
        mode === "pariwisata"
          ? Math.max(45, 86 - (c.depth < 1 ? 26 : exposure * 18))
          : Math.min(96, (c.depth < 1.5 ? 88 : 66) + exposure * 12),
        mode === "pariwisata" ? (c.depth < 1 ? 52 : 78) : c.depth < 1.5 ? 90 : 62,
        85,
      ].map((v) => Math.max(0, Math.min(100, v)));

      let total = 0;
      for (let k = 0; k < CRIT_IDS.length; k++) total += feats[k] * weights[k];
      rows.push(feats);
      jsScores.push(Math.max(0, Math.min(100, total)));
      latlons.push([Number(c.lat.toFixed(5)), Number(c.lon.toFixed(5))]);
    }

    const payload = {
      critIds: CRIT_IDS,
      critLabels: CRIT_IDS.reduce<Record<string, string>>((acc, c) => {
        acc[c] = CRITERIA_LABEL[c];
        return acc;
      }, {}),
      weights,
      X: rows,
      jsScores,
      threshold: thr,
      nIter,
      sigma: 4.0,
      seed: 42,
      latlons,
      datum: "LLWS",
      realIndicators: REAL_INDICATORS,
      simulatedIndicators: SIMULATED_INDICATORS,
    };

    // Coba jalankan python/mcda_engine.py terlebih dahulu; bila python3 tidak tersedia, pakai fallback TS identik
    let parsed: Record<string, unknown>;
    try {
      const script = path.join(process.cwd(), "python", "mcda_engine.py");
      const result = await new Promise<string>((resolve, reject) => {
        const py = spawn(process.env.PYTHON_BIN || "python3", [script], {
          cwd: process.cwd(),
          env: { ...process.env, PYTHONIOENCODING: "utf-8" },
        });
        let out = "";
        let err = "";
        const timer = setTimeout(() => {
          py.kill("SIGKILL");
          reject(new Error("Timeout python3"));
        }, 12_000);
        py.stdout.on("data", (d) => (out += d.toString()));
        py.stderr.on("data", (d) => (err += d.toString()));
        py.on("error", (e) => {
          clearTimeout(timer);
          reject(e);
        });
        py.on("close", (code) => {
          clearTimeout(timer);
          if (code === 0 && out.trim()) resolve(out);
          else reject(new Error(`python exit ${code}: ${err.slice(0, 200)}`));
        });
        py.stdin.write(JSON.stringify(payload));
        py.stdin.end();
      });
      parsed = JSON.parse(result) as Record<string, unknown>;
    } catch {
      parsed = runTsMonteCarloFallback(payload);
    }

    return NextResponse.json({
      ...parsed,
      meta: {
        configId: cfg.id,
        configLabel: cfg.label,
        kedalamanMin,
        datum: "LLWS",
        areaHa: 13.15,
        wilayah: "Perairan Pantai Losari (Survei USV & DEM 365×360 m)",
      },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Kesalahan tidak diketahui";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
