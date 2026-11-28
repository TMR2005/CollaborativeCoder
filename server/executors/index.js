const axios = require('axios');
const fs = require('fs/promises');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const crypto = require('crypto');

const MAX_OUTPUT = 50000;
const DEFAULT_TIMEOUT_MS = 15000;

function truncateOutput(output = '') {
  if (!output) return '';
  if (output.length > MAX_OUTPUT) {
    return output.slice(0, MAX_OUTPUT) + '\n...output truncated';
  }
  return output;
}

/**
 * Language metadata mapped per execution provider.
 * Judge0 CE standard language IDs: https://ce.judge0.com/languages
 */
const LANGUAGE_MAP = {
  python: {
    filename: 'main.py',
    judge0Id: 71, // Python (3.8.1)
    onecompiler: 'python',
    jdoodle: { language: 'python3', versionIndex: '4' },
    piston: { language: 'python', version: '*' },
  },
  javascript: {
    filename: 'main.js',
    judge0Id: 63, // JavaScript (Node.js 12.14.0)
    onecompiler: 'nodejs',
    jdoodle: { language: 'nodejs', versionIndex: '4' },
    piston: { language: 'javascript', version: '*' },
  },
  typescript: {
    filename: 'main.ts',
    judge0Id: 74, // TypeScript (3.7.4)
    onecompiler: 'typescript',
    jdoodle: { language: 'typescript', versionIndex: '0' },
    piston: { language: 'typescript', version: '*' },
  },
  cpp: {
    filename: 'main.cpp',
    judge0Id: 54, // C++ (GCC 9.2.0)
    onecompiler: 'cpp',
    jdoodle: { language: 'cpp17', versionIndex: '1' },
    piston: { language: 'c++', version: '*' },
  },
  c: {
    filename: 'main.c',
    judge0Id: 50, // C (GCC 9.2.0)
    onecompiler: 'c',
    jdoodle: { language: 'c', versionIndex: '5' },
    piston: { language: 'c', version: '*' },
  },
  java: {
    filename: 'Main.java',
    judge0Id: 62, // Java (OpenJDK 13.0.1)
    onecompiler: 'java',
    jdoodle: { language: 'java', versionIndex: '4' },
    piston: { language: 'java', version: '*' },
  },
  go: {
    filename: 'main.go',
    judge0Id: 60, // Go (1.13.5)
    onecompiler: 'go',
    jdoodle: { language: 'go', versionIndex: '4' },
    piston: { language: 'go', version: '*' },
  },
  rust: {
    filename: 'main.rs',
    judge0Id: 73, // Rust (1.40.0)
    onecompiler: 'rust',
    jdoodle: { language: 'rust', versionIndex: '4' },
    piston: { language: 'rust', version: '*' },
  },
};

function resolveProvider() {
  const configured = (process.env.EXECUTION_PROVIDER || 'auto').toLowerCase().trim();
  if (configured !== 'auto') {
    return configured;
  }

  if (process.env.JUDGE0_API_URL) return 'judge0';
  if (process.env.ONECOMPILER_API_KEY) return 'onecompiler';
  if (process.env.JDOODLE_CLIENT_ID && process.env.JDOODLE_CLIENT_SECRET) return 'jdoodle';
  if (process.env.PISTON_API_URL) return 'piston';
  if (process.env.ALLOW_LOCAL_EXECUTION === 'true') return 'local';

  return null;
}

function normalizeResult({ type, output, time, memory, provider }) {
  return {
    type,
    output: truncateOutput(output || ''),
    time: time ?? null,
    memory: memory ?? null,
    provider,
  };
}

/**
 * Judge0 CE adapter (self-hosted CE or hosted Judge0 endpoint).
 * Supports base64_encoded=false with wait=true, and falls back to polling if queued.
 */
async function executeWithJudge0({ sourceCode, language, input }) {
  const lang = LANGUAGE_MAP[language];
  const baseUrl = (process.env.JUDGE0_API_URL || '').replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('JUDGE0_API_URL is not configured');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (process.env.JUDGE0_API_KEY) {
    const headerName = process.env.JUDGE0_API_KEY_HEADER || 'X-RapidAPI-Key';
    headers[headerName] = process.env.JUDGE0_API_KEY;
    if (process.env.JUDGE0_RAPIDAPI_HOST) {
      headers['X-RapidAPI-Host'] = process.env.JUDGE0_RAPIDAPI_HOST;
    }
  }
  if (process.env.JUDGE0_AUTH_TOKEN) {
    headers['X-Auth-Token'] = process.env.JUDGE0_AUTH_TOKEN;
  }

  const submitRes = await axios.post(
    `${baseUrl}/submissions?base64_encoded=false&wait=true`,
    {
      source_code: sourceCode,
      language_id: lang.judge0Id,
      stdin: input || '',
    },
    { headers, timeout: DEFAULT_TIMEOUT_MS }
  );

  let data = submitRes.data;

  // Poll if Judge0 returned a token without waiting (status id 1: In Queue, 2: Processing)
  if (data?.token && (!data.status || data.status.id <= 2)) {
    const maxPolls = 15;
    for (let i = 0; i < maxPolls; i++) {
      await new Promise(r => setTimeout(r, 700));
      const pollRes = await axios.get(
        `${baseUrl}/submissions/${data.token}?base64_encoded=false`,
        { headers, timeout: DEFAULT_TIMEOUT_MS }
      );
      data = pollRes.data;
      if (data?.status?.id > 2) break;
    }
  }

  const statusId = data?.status?.id;
  // Status 3 = Accepted, 6 = Compilation Error, 5 = Time Limit Exceeded, >=7 = Runtime/Internal Error
  if (statusId === 6) {
    return normalizeResult({
      type: 'compile_error',
      output: data.compile_output || data.message || 'Compilation Error',
      time: data.time,
      memory: data.memory,
      provider: 'judge0',
    });
  }

  if (statusId === 5) {
    return normalizeResult({
      type: 'runtime_error',
      output: 'Time Limit Exceeded',
      time: data.time,
      memory: data.memory,
      provider: 'judge0',
    });
  }

  if (statusId && statusId !== 3) {
    return normalizeResult({
      type: 'runtime_error',
      output: data.stderr || data.compile_output || data.message || data.status?.description || 'Execution failed',
      time: data.time,
      memory: data.memory,
      provider: 'judge0',
    });
  }

  return normalizeResult({
    type: 'success',
    output: data.stdout || data.stderr || '',
    time: data.time,
    memory: data.memory,
    provider: 'judge0',
  });
}

/**
 * OneCompiler API adapter (https://api.onecompiler.com/v1/run).
 */
async function executeWithOneCompiler({ sourceCode, language, input }) {
  const lang = LANGUAGE_MAP[language];
  const apiKey = process.env.ONECOMPILER_API_KEY;
  if (!apiKey) {
    throw new Error('ONECOMPILER_API_KEY is not configured');
  }

  const apiUrl = process.env.ONECOMPILER_API_URL || 'https://api.onecompiler.com/v1/run';
  const res = await axios.post(
    apiUrl,
    {
      language: lang.onecompiler,
      stdin: input || '',
      files: [
        {
          name: lang.filename,
          content: sourceCode,
        },
      ],
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': apiKey,
      },
      timeout: DEFAULT_TIMEOUT_MS,
    }
  );

  const data = res.data;
  if (data.status === 'failed' || data.exception || data.stderr) {
    const isCompile = Boolean(data.compilationTime === undefined && data.exception && /compile|syntax/i.test(data.exception));
    return normalizeResult({
      type: isCompile ? 'compile_error' : 'runtime_error',
      output: data.stderr || data.exception || data.stdout || 'Execution failed',
      time: data.executionTime != null ? `${data.executionTime}ms` : null,
      provider: 'onecompiler',
    });
  }

  return normalizeResult({
    type: 'success',
    output: data.stdout || '',
    time: data.executionTime != null ? `${data.executionTime}ms` : null,
    provider: 'onecompiler',
  });
}

/**
 * JDoodle REST API adapter (https://api.jdoodle.com/v1/execute).
 */
async function executeWithJDoodle({ sourceCode, language, input }) {
  const lang = LANGUAGE_MAP[language];
  const clientId = process.env.JDOODLE_CLIENT_ID;
  const clientSecret = process.env.JDOODLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error('JDOODLE_CLIENT_ID and JDOODLE_CLIENT_SECRET are not configured');
  }

  const res = await axios.post(
    'https://api.jdoodle.com/v1/execute',
    {
      clientId,
      clientSecret,
      script: sourceCode,
      stdin: input || '',
      language: lang.jdoodle.language,
      versionIndex: lang.jdoodle.versionIndex,
    },
    {
      headers: { 'Content-Type': 'application/json' },
      timeout: DEFAULT_TIMEOUT_MS,
    }
  );

  const data = res.data;
  if (data.error) {
    return normalizeResult({
      type: 'runtime_error',
      output: data.error,
      provider: 'jdoodle',
    });
  }

  const isError = data.statusCode && data.statusCode >= 400;
  return normalizeResult({
    type: isError ? 'runtime_error' : 'success',
    output: data.output || '',
    time: data.cpuTime != null ? `${data.cpuTime}s` : null,
    memory: data.memory != null ? `${data.memory}KB` : null,
    provider: 'jdoodle',
  });
}

/**
 * Self-hosted Piston adapter (https://<your-piston-host>/api/v2/execute).
 */
async function executeWithPiston({ sourceCode, language, input }) {
  const lang = LANGUAGE_MAP[language];
  const baseUrl = (process.env.PISTON_API_URL || '').replace(/\/+$/, '');
  if (!baseUrl) {
    throw new Error('PISTON_API_URL is not configured');
  }

  const headers = { 'Content-Type': 'application/json' };
  if (process.env.PISTON_API_KEY) {
    headers['Authorization'] = `Bearer ${process.env.PISTON_API_KEY}`;
  }

  const endpoint = baseUrl.endsWith('/execute') ? baseUrl : `${baseUrl}/api/v2/execute`;
  const res = await axios.post(
    endpoint,
    {
      language: lang.piston.language,
      version: lang.piston.version,
      files: [{ name: lang.filename, content: sourceCode }],
      stdin: input || '',
    },
    { headers, timeout: DEFAULT_TIMEOUT_MS }
  );

  const { compile, run } = res.data || {};
  if (compile && compile.code !== 0) {
    return normalizeResult({
      type: 'compile_error',
      output: compile.stderr || compile.output || 'Compilation Error',
      provider: 'piston',
    });
  }

  if (run && run.code !== 0) {
    return normalizeResult({
      type: 'runtime_error',
      output: run.stderr || run.output || `Exited with code ${run.code}`,
      provider: 'piston',
    });
  }

  return normalizeResult({
    type: 'success',
    output: run?.stdout || run?.output || '',
    provider: 'piston',
  });
}

/**
 * Development-only local execution fallback (opt-in via ALLOW_LOCAL_EXECUTION=true).
 * Never enabled by default to avoid running untrusted user code on the host.
 */
function spawnCommand(command, args, input, timeout, cwd) {
  return new Promise(resolve => {
    const proc = spawn(command, args, { cwd });
    let stdout = '';
    let stderr = '';
    let killed = false;

    const timer = setTimeout(() => {
      killed = true;
      proc.kill('SIGKILL');
    }, timeout);

    proc.stdout.on('data', data => {
      stdout += data.toString();
    });

    proc.stderr.on('data', data => {
      stderr += data.toString();
    });

    proc.on('error', err => {
      clearTimeout(timer);
      resolve({ success: false, stdout: '', stderr: err.message });
    });

    proc.on('close', code => {
      clearTimeout(timer);
      if (killed) {
        return resolve({ success: false, stdout: '', stderr: 'Time Limit Exceeded' });
      }
      resolve({ success: code === 0, stdout, stderr });
    });

    if (input) {
      proc.stdin.write(input);
    }
    proc.stdin.end();
  });
}

async function executeLocally({ sourceCode, language, input }) {
  const localConfigs = {
    python: {
      ext: 'py',
      run: fp => ({ command: 'python3', args: [fp] }),
    },
    javascript: {
      ext: 'js',
      run: fp => ({ command: 'node', args: [fp] }),
    },
    cpp: {
      ext: 'cpp',
      compile: (fp, dir) => ({
        command: 'g++',
        args: [fp, '-O2', '-std=c++17', '-o', path.join(dir, 'main')],
      }),
      run: (_, dir) => ({ command: path.join(dir, 'main'), args: [] }),
    },
  };

  const cfg = localConfigs[language];
  if (!cfg) {
    return normalizeResult({
      type: 'error',
      output: `Local dev executor only supports python, javascript, and cpp (got "${language}")`,
      provider: 'local',
    });
  }

  const tempDir = path.join(os.tmpdir(), `exec-${crypto.randomUUID()}`);
  await fs.mkdir(tempDir, { recursive: true });

  try {
    const filepath = path.join(tempDir, `main.${cfg.ext}`);
    await fs.writeFile(filepath, sourceCode);

    if (cfg.compile) {
      const compileCmd = cfg.compile(filepath, tempDir);
      const compileRes = await spawnCommand(compileCmd.command, compileCmd.args, '', 10000, tempDir);
      if (!compileRes.success) {
        return normalizeResult({
          type: 'compile_error',
          output: compileRes.stderr,
          provider: 'local',
        });
      }
    }

    const runCmd = cfg.run(filepath, tempDir);
    const runRes = await spawnCommand(runCmd.command, runCmd.args, input, 5000, tempDir);
    if (!runRes.success) {
      return normalizeResult({
        type: 'runtime_error',
        output: runRes.stderr || 'Runtime error',
        provider: 'local',
      });
    }

    return normalizeResult({
      type: 'success',
      output: runRes.stdout || '',
      provider: 'local',
    });
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

const PROVIDERS = {
  judge0: executeWithJudge0,
  onecompiler: executeWithOneCompiler,
  jdoodle: executeWithJDoodle,
  piston: executeWithPiston,
  local: executeLocally,
};

/**
 * Unified code execution entry point.
 * Delegates to the configured sandboxed execution provider.
 */
async function executeCode({ sourceCode, language, input = '' }) {
  if (!LANGUAGE_MAP[language]) {
    return normalizeResult({
      type: 'error',
      output: `Unsupported language: ${language}`,
      provider: 'none',
    });
  }

  const providerName = resolveProvider();
  if (!providerName || !PROVIDERS[providerName]) {
    return normalizeResult({
      type: 'internal_error',
      output:
        'No code execution provider configured. Set EXECUTION_PROVIDER (judge0 | onecompiler | jdoodle | piston) and its credentials (e.g. JUDGE0_API_URL or ONECOMPILER_API_KEY) in server/.env.',
      provider: 'unconfigured',
    });
  }

  try {
    return await PROVIDERS[providerName]({ sourceCode, language, input });
  } catch (err) {
    const detail = err.response?.data?.message || err.response?.data?.error || err.message;
    return normalizeResult({
      type: 'internal_error',
      output: `Execution provider (${providerName}) failed: ${detail}`,
      provider: providerName,
    });
  }
}

module.exports = {
  executeCode,
  resolveProvider,
  SUPPORTED_LANGUAGES: Object.keys(LANGUAGE_MAP),
};
