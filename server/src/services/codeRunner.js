const PISTON_API_URL =
  process.env.PISTON_API_URL || 'https://emkc.org/api/v2/piston/execute';
const WANDBOX_BASE_URL = 'https://wandbox.org/api';
const EXECUTION_TIMEOUT_MS = 10000;

const PISTON_RUNTIME_MAP = {
  javascript: { language: 'javascript', version: '*', fileName: 'main.js' },
  python: { language: 'python', version: '*', fileName: 'main.py' },
  java: { language: 'java', version: '*', fileName: 'Main.java' },
  cpp: { language: 'c++', version: '*', fileName: 'main.cpp' },
};

const WANDBOX_PREFIX_MAP = {
  javascript: ['nodejs-head', 'nodejs-'],
  python: ['cpython-3.', 'cpython-head', 'cpython-'],
  java: ['openjdk-jdk-', 'openjdk-head', 'openjdk-'],
  cpp: ['gcc-head', 'gcc-'],
};

let cachedWandboxCompilers = null;

const combineOutput = (...parts) =>
  parts
    .filter((part) => typeof part === 'string' && part.length > 0)
    .join('\n')
    .trimEnd();

/**
 * Execute code via Piston API v2 with a strict AbortController timeout.
 */
async function executeWithPiston({ language, code, stdin }) {
  const runtime = PISTON_RUNTIME_MAP[language];
  if (!runtime) {
    throw new Error(`Unsupported language for Piston: ${language}`);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), EXECUTION_TIMEOUT_MS);
  const startTime = Date.now();

  try {
    const headers = { 'Content-Type': 'application/json' };
    if (process.env.PISTON_API_KEY) {
      headers.Authorization = process.env.PISTON_API_KEY;
    }

    const response = await fetch(PISTON_API_URL, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        language: runtime.language,
        version: runtime.version,
        files: [{ name: runtime.fileName, content: code }],
        stdin: stdin || '',
        run_timeout: EXECUTION_TIMEOUT_MS,
        compile_timeout: EXECUTION_TIMEOUT_MS,
      }),
    });

    const execTimeMs = Math.max(0, Date.now() - startTime);

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      const err = new Error(
        `Piston API responded with HTTP ${response.status}${errorText ? `: ${errorText}` : ''}`
      );
      err.httpStatus = response.status;
      throw err;
    }

    const data = await response.json();

    // Handle compile stage errors (Java / C++)
    if (data.compile && data.compile.code !== 0) {
      if (data.compile.signal === 'SIGKILL' || data.compile.signal === 'SIGXCPU') {
        return {
          output: combineOutput(
            data.compile.stdout,
            data.compile.stderr,
            'Compilation timed out.'
          ),
          status: 'TIMEOUT',
          execTimeMs,
        };
      }

      return {
        output:
          combineOutput(data.compile.stdout, data.compile.stderr) || 'Compilation failed.',
        status: 'ERROR',
        execTimeMs,
      };
    }

    const run = data.run || {};
    const combined = combineOutput(run.stdout, run.stderr);

    if (run.signal === 'SIGKILL' || run.signal === 'SIGXCPU') {
      return {
        output: combined || `Execution timed out after ${EXECUTION_TIMEOUT_MS} ms.`,
        status: 'TIMEOUT',
        execTimeMs,
      };
    }

    if (run.code !== 0 || run.signal) {
      return {
        output: combined || `Process exited with code ${run.code ?? 'unknown'}.`,
        status: 'ERROR',
        execTimeMs,
      };
    }

    return {
      output: combined,
      status: 'ACCEPTED',
      execTimeMs,
    };
  } catch (error) {
    if (error.name === 'AbortError') {
      return {
        output: `Execution timed out after ${EXECUTION_TIMEOUT_MS} ms.`,
        status: 'TIMEOUT',
        execTimeMs: EXECUTION_TIMEOUT_MS,
      };
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Resolve the best matching Wandbox compiler ID for a given language.
 */
async function resolveWandboxCompiler(language, signal) {
  if (!cachedWandboxCompilers) {
    const res = await fetch(`${WANDBOX_BASE_URL}/list.json`, { signal });
    if (!res.ok) {
      throw new Error(`Failed to fetch Wandbox compilers (HTTP ${res.status}).`);
    }
    cachedWandboxCompilers = await res.json();
  }

  const prefixes = WANDBOX_PREFIX_MAP[language] || [];
  for (const prefix of prefixes) {
    const matches = cachedWandboxCompilers.filter((item) =>
      item.name.startsWith(prefix)
    );
    if (matches.length > 0) {
      return matches[0].name;
    }
  }

  throw new Error(`No Wandbox compiler found for language: ${language}`);
}

/**
 * Fallback sandbox execution via Wandbox API if Piston is unavailable/restricted.
 */
async function executeWithWandbox({ language, code, stdin }) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), EXECUTION_TIMEOUT_MS);
  const startTime = Date.now();

  try {
    const compiler = await resolveWandboxCompiler(language, controller.signal);

    // Wandbox compiles Java as prog.java, so a public class Main must be non-public
    const preparedCode =
      language === 'java'
        ? code.replace(/\bpublic\s+class\s+Main\b/g, 'class Main')
        : code;

    const response = await fetch(`${WANDBOX_BASE_URL}/compile.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        compiler,
        code: preparedCode,
        stdin: stdin || '',
        save: false,
      }),
    });

    const execTimeMs = Math.max(0, Date.now() - startTime);

    if (!response.ok) {
      throw new Error(`Wandbox API responded with HTTP ${response.status}`);
    }

    const data = await response.json();
    const combined = combineOutput(
      data.compiler_error,
      data.program_output,
      data.program_error
    );

    if (data.signal === 'SIGKILL' || data.signal === 'SIGXCPU') {
      return {
        output: combined || `Execution timed out after ${EXECUTION_TIMEOUT_MS} ms.`,
        status: 'TIMEOUT',
        execTimeMs,
      };
    }

    if (data.status !== '0' || Boolean(data.compiler_error)) {
      return {
        output: combined || `Process exited with status ${data.status ?? 'error'}.`,
        status: 'ERROR',
        execTimeMs,
      };
    }

    return {
      output: combined,
      status: 'ACCEPTED',
      execTimeMs,
    };
  } catch (error) {
    if (error.name === 'AbortError') {
      return {
        output: `Execution timed out after ${EXECUTION_TIMEOUT_MS} ms.`,
        status: 'TIMEOUT',
        execTimeMs: EXECUTION_TIMEOUT_MS,
      };
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Run code in a remote sandbox (Piston primary, Wandbox fallback) with timeout & error handling.
 */
export async function executeCode({ language, code, stdin = '' }) {
  const startTime = Date.now();

  try {
    return await executeWithPiston({ language, code, stdin });
  } catch (pistonError) {
    console.warn(
      `[CodeRunner] Piston failed (${pistonError.message}). Falling back to Wandbox...`
    );

    try {
      return await executeWithWandbox({ language, code, stdin });
    } catch (fallbackError) {
      const execTimeMs = Math.max(0, Date.now() - startTime);
      console.error('[CodeRunner] All sandbox runners failed:', fallbackError.message);
      return {
        output: `Code execution sandbox is currently unreachable.\nPrimary: ${pistonError.message}\nFallback: ${fallbackError.message}`,
        status: 'ERROR',
        execTimeMs,
      };
    }
  }
}
