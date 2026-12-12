/**
 * Mesin Analisis Sensitivitas MCDA Monte Carlo murni TypeScript (serverless-ready untuk Vercel).
 * Mengimplementasikan algoritma matematis yang sama dengan `python/mcda_engine.py`:
 *  - Normalisasi bobot kriteria (jumlah = 1,0)
 *  - Simulasi Monte Carlo dengan derau Gaussian (PRNG ber-seed Mulberry32 + Box-Muller)
 *  - Klasifikasi 4 kelas kesesuaian (S1, S2, S3, N) dan stabilitas kelas dominan per sel
 *  - Indeks sensitivitas tiap kriteria = std(X[:, k] * w[k]) dinormalisasi 0–100%
 */

import type { CriterionId } from "@/lib/analysis-engine";

export interface McdaSensitivityInput {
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
  realIndicators: CriterionId[];
  simulatedIndicators: CriterionId[];
}

export interface McdaSensitivityOutput {
  engine: string;
  numpyVersion: null;
  nIter: number;
  nCells: number;
  nCrit: number;
  sigma: number;
  seed: number;
  agreement: {
    meanDiff: number;
    maxDiff: number;
    pctWithin1: number;
  };
  jsClassCounts: { S1: number; S2: number; S3: number; N: number };
  global: {
    mean: number;
    std: number;
    ci95: number;
    s1ShareMean: number;
    s1ShareStd: number;
    hist: { bins: number[]; counts: number[] };
  };
  classProbMean: { S1: number; S2: number; S3: number; N: number };
  stabilityMean: number;
  stabilityMin: number;
  sensitivity: { id: CriterionId; label: string; sens: number; norm: number }[];
  unstableCells: {
    stability: number;
    probS1: number;
    probS2: number;
    probS3: number;
    probN: number;
    lat: number;
    lon: number;
  }[];
  weightsNormalized: Record<string, number>;
  weightSum: number;
  datum: string;
  dataProvenance: {
    real: CriterionId[];
    simulated: CriterionId[];
  };
  demo: false;
}

export function runMcdaSensitivityTs(payload: McdaSensitivityInput): McdaSensitivityOutput {
  const {
    critIds,
    critLabels,
    X,
    jsScores,
    threshold: thr,
    nIter,
    sigma,
    seed,
    latlons,
    realIndicators,
    simulatedIndicators,
  } = payload;

  const wSum = payload.weights.reduce((a, b) => a + b, 0) || 1;
  const weights = payload.weights.map((w) => w / wSum);
  const nCells = X.length;
  const nCrit = critIds.length;

  // PRNG deterministik Mulberry32 + transformasi Box-Muller (N(0, 1))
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

  // 1) Validasi silang skor dasar deterministik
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

  // 2) Simulasi Monte Carlo nIter iterasi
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
    return s / Math.max(1, arr.length);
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

  // 3) Probabilitas & stabilitas kelas dominan per sel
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

  // 4) Sensitivitas per kriteria = std(X[:, k] * w[k])
  const sens = critIds.map((_, k) => {
    let m = 0;
    for (let i = 0; i < nCells; i++) m += X[i][k] * weights[k];
    m /= Math.max(1, nCells);
    let v = 0;
    for (let i = 0; i < nCells; i++) v += (X[i][k] * weights[k] - m) ** 2;
    return Math.sqrt(v / Math.max(1, nCells));
  });
  const maxSens = Math.max(...sens, 1e-9);
  const sensitivity = critIds
    .map((id, i) => ({
      id,
      label: critLabels[id] ?? id,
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
    engine: "TypeScript Monte Carlo (Node.js serverless-ready)",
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
      real: realIndicators,
      simulated: simulatedIndicators,
    },
    demo: false,
  };
}
