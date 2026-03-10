"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import ReactMarkdown from "react-markdown";

// Next.js API route proxy with 5-min timeout → http://127.0.0.1:8000/api/v1/analyze
const ANALYZE_URL = "/api/analyze";

interface Patch {
  path: string;
  content: string;
}

interface AnalysisResult {
  status: string;
  risk_report: string;
  patches: Patch[];
  analyzed_files: string[];
}

const DEMO_DATA: AnalysisResult = {
  status: "success",
  risk_report: `## Security Risk Assessment Report

### Critical Findings

**1. Hardcoded Secrets Detected**
- \`config/database.py\` — AWS secret key found in plain text
- \`docker-compose.yml\` — Database password exposed as environment variable default

### High Severity

**2. Vulnerable Docker Base Images**
- \`Dockerfile\` uses \`python:3.9\` (unpinned) — susceptible to supply chain attacks
- Recommend pinning to \`python:3.11-slim-bookworm@sha256:...\`

**3. Outdated Dependencies**
- \`requests==2.27.0\` — CVE-2023-32681 (SSRF vulnerability)
- \`cryptography==3.4.8\` — Multiple CVEs patched in 41.x

### Medium Severity

**4. Missing Security Headers**
- FastAPI app does not set \`X-Content-Type-Options\`, \`X-Frame-Options\`

**5. CI/CD Pipeline Issues**
- \`.github/workflows/deploy.yml\` — No secrets scanning step
- No SAST (Static Analysis Security Testing) stage

### Summary
> **Risk Score: 8.2 / 10** — Immediate remediation recommended for critical items.`,
  patches: [
    {
      path: "requirements.txt",
      content:
        "# Updated dependencies\nrequests==2.31.0\ncryptography==42.0.5\nuvicorn==0.29.0\nfastapi==0.111.0",
    },
    {
      path: "Dockerfile",
      content:
        "FROM python:3.11-slim-bookworm\nWORKDIR /app\nCOPY requirements.txt .\nRUN pip install --no-cache-dir -r requirements.txt\nCOPY . .\nEXPOSE 8000\nCMD [\"uvicorn\", \"app.main:app\", \"--host\", \"0.0.0.0\", \"--port\", \"8000\"]",
    },
    {
      path: "config/database.py",
      content:
        "import os\nfrom dotenv import load_dotenv\n\nload_dotenv()\n\nDATABASE_URL = os.getenv('DATABASE_URL')\nAWS_ACCESS_KEY = os.getenv('AWS_ACCESS_KEY_ID')\nAWS_SECRET_KEY = os.getenv('AWS_SECRET_ACCESS_KEY')",
    },
  ],
  analyzed_files: [
    "Dockerfile",
    "docker-compose.yml",
    "requirements.txt",
    "config/database.py",
    ".github/workflows/deploy.yml",
    "app/main.py",
    "app/core/config.py",
  ],
};

const fadeUp = {
  hidden: { opacity: 0, y: 24 },
  show: { opacity: 1, y: 0, transition: { duration: 0.4 } },
};

const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.08 } },
};

export default function Home() {
  const [repoPath, setRepoPath] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activePatch, setActivePatch] = useState<number>(0);

  const analyze = async (demo = false) => {
    if (demo) {
      setLoading(true);
      setError(null);
      setResult(null);
      await new Promise((r) => setTimeout(r, 1800));
      setResult(DEMO_DATA);
      setLoading(false);
      return;
    }

    if (!repoPath.trim()) {
      setError("Please enter a repository path or GitHub URL.");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await fetch(ANALYZE_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ repo_path: repoPath.trim() }),
      });

      if (!res.ok) {
        let detail = `HTTP ${res.status}`;
        try {
          const err = await res.json();
          detail = err.detail || detail;
        } catch {
          // body wasn't JSON
        }
        if (res.status === 404) {
          throw new Error("Backend not reachable. Make sure uvicorn is running on port 8000.");
        }
        throw new Error(`[${res.status}] ${detail}`);
      }

      const data: AnalysisResult = await res.json();
      setResult(data);
    } catch (e: unknown) {
      if (e instanceof TypeError && e.message.includes("fetch")) {
        setError("Cannot connect to backend. Run: python -m uvicorn app.main:app --reload");
      } else {
        setError(e instanceof Error ? e.message : "An unexpected error occurred.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen px-4 py-10 md:px-10">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="text-center mb-10"
      >
        <div className="inline-flex items-center gap-2 glass rounded-full px-4 py-1.5 text-xs text-purple-300 font-medium mb-4">
          <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
          LangGraph · RAG · Multi-Agent
        </div>
        <h1 className="text-4xl md:text-5xl font-bold text-white mb-3 tracking-tight">
          Agentic DevOps{" "}
          <span className="bg-gradient-to-r from-purple-400 to-pink-400 bg-clip-text text-transparent">
            Copilot
          </span>
        </h1>
        <p className="text-slate-400 text-lg max-w-xl mx-auto">
          Autonomous security analysis, risk assessment, and patch generation
          for your codebase.
        </p>
      </motion.div>

      {/* Search Bar */}
      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.15, duration: 0.4 }}
        className="max-w-2xl mx-auto mb-10"
      >
        <div className="glass-strong rounded-2xl p-3 flex gap-2 shadow-lg shadow-purple-900/20">
          <input
            type="text"
            value={repoPath}
            onChange={(e) => setRepoPath(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && analyze()}
            placeholder="/path/to/local/repo  or  https://github.com/user/repo"
            className="flex-1 bg-transparent text-white placeholder-slate-500 text-sm px-3 outline-none"
          />
          <button
            onClick={() => analyze(true)}
            disabled={loading}
            className="text-xs font-semibold px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 transition-all disabled:opacity-40"
          >
            Demo
          </button>
          <button
            onClick={() => analyze()}
            disabled={loading}
            className="text-sm font-semibold px-5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-500 hover:to-pink-500 text-white transition-all disabled:opacity-40 shadow-md shadow-purple-900/30"
          >
            {loading ? "Analyzing…" : "Analyze"}
          </button>
        </div>
        {error && (
          <p className="text-red-400 text-sm mt-2 text-center">{error}</p>
        )}
      </motion.div>

      {/* Loading State */}
      <AnimatePresence>
        {loading && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="flex flex-col items-center gap-4 py-16"
          >
            <div className="relative w-14 h-14">
              <div className="absolute inset-0 rounded-full border-2 border-purple-500/30" />
              <div className="absolute inset-0 rounded-full border-t-2 border-purple-400 animate-spin" />
            </div>
            <div className="text-slate-400 text-sm text-center space-y-1">
              <p className="animate-pulse">Running autonomous agents…</p>
              <p className="text-slate-600 text-xs">
                Repo Parser → Risk Assessor → Patch Generator
              </p>
              <p className="text-slate-700 text-xs mt-2">
                This can take 1–3 minutes for large repos.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Results */}
      <AnimatePresence>
        {result && !loading && (
          <motion.div
            variants={stagger}
            initial="hidden"
            animate="show"
            className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6"
          >
            {/* Risk Report — spans 2 cols */}
            <motion.div
              variants={fadeUp}
              className="lg:col-span-2 glass rounded-2xl p-6 shadow-lg shadow-purple-900/10"
            >
              <div className="flex items-center gap-2 mb-4">
                <span className="text-lg">🛡️</span>
                <h2 className="text-white font-semibold text-lg">
                  Risk Assessment
                </h2>
                <span className="ml-auto text-xs px-2.5 py-1 rounded-full bg-red-500/20 text-red-300 font-medium border border-red-500/30">
                  Critical
                </span>
              </div>
              <div className="prose-dark text-sm overflow-y-auto max-h-[420px] pr-1">
                <ReactMarkdown>{result.risk_report}</ReactMarkdown>
              </div>
            </motion.div>

            {/* Analyzed Files */}
            <motion.div
              variants={fadeUp}
              className="glass rounded-2xl p-6 shadow-lg shadow-purple-900/10"
            >
              <div className="flex items-center gap-2 mb-4">
                <span className="text-lg">📁</span>
                <h2 className="text-white font-semibold text-lg">
                  Analyzed Files
                </h2>
                <span className="ml-auto text-xs px-2.5 py-1 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  {result.analyzed_files.length}
                </span>
              </div>
              <ul className="space-y-2 overflow-y-auto max-h-[380px] pr-1">
                {result.analyzed_files.map((file, i) => (
                  <li
                    key={i}
                    className="flex items-center gap-2 text-xs text-slate-300 bg-white/5 rounded-lg px-3 py-2 font-mono"
                  >
                    <span className="text-purple-400">▸</span>
                    {file}
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* Patches */}
            {result.patches.length > 0 && (
              <motion.div
                variants={fadeUp}
                className="lg:col-span-3 glass rounded-2xl p-6 shadow-lg shadow-purple-900/10"
              >
                <div className="flex items-center gap-2 mb-4">
                  <span className="text-lg">⚡</span>
                  <h2 className="text-white font-semibold text-lg">
                    Proposed Patches
                  </h2>
                  <span className="ml-auto text-xs px-2.5 py-1 rounded-full bg-green-500/20 text-green-300 border border-green-500/30">
                    {result.patches.length} fixes ready
                  </span>
                </div>

                {/* Tabs */}
                <div className="flex gap-2 mb-4 flex-wrap">
                  {result.patches.map((patch, i) => (
                    <button
                      key={i}
                      onClick={() => setActivePatch(i)}
                      className={`text-xs font-mono px-3 py-1.5 rounded-lg transition-all ${
                        activePatch === i
                          ? "bg-purple-600/60 text-white border border-purple-500/50"
                          : "bg-white/5 text-slate-400 hover:bg-white/10 border border-white/10"
                      }`}
                    >
                      {patch.path}
                    </button>
                  ))}
                </div>

                {/* Code Block */}
                <div className="relative">
                  <pre className="bg-black/40 border border-purple-500/20 rounded-xl p-4 text-xs text-green-300 font-mono overflow-x-auto leading-relaxed max-h-64">
                    {result.patches[activePatch]?.content}
                  </pre>
                  <button
                    onClick={() =>
                      navigator.clipboard.writeText(
                        result.patches[activePatch]?.content ?? ""
                      )
                    }
                    className="absolute top-3 right-3 text-xs px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 transition-all"
                  >
                    Copy
                  </button>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Empty State */}
      {!loading && !result && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="text-center py-20"
        >
          <div className="text-6xl mb-4">🤖</div>
          <p className="text-slate-500 text-sm">
            Enter a repo path above or click{" "}
            <span className="text-purple-400 font-medium">Demo</span> to see a
            sample analysis.
          </p>
        </motion.div>
      )}
    </main>
  );
}
