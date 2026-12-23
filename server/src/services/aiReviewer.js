const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const AI_TIMEOUT_MS = 15000;

const buildReviewPrompt = ({ code, language, latestSubmission, roomTitle }) => {
  const submissionContext = latestSubmission
    ? `Latest Execution Status: ${latestSubmission.status} (${latestSubmission.execTimeMs} ms)\nLatest Output:\n${latestSubmission.output || '(no output)'}`
    : 'No execution runs recorded yet.';

  return [
    'You are a Senior Software Engineer conducting a technical coding interview review.',
    `Interview Room: ${roomTitle || 'Technical Interview'}`,
    `Language: ${language}`,
    '',
    'Candidate Code:',
    '```' + language,
    code || '(empty)',
    '```',
    '',
    submissionContext,
    '',
    'Provide a concise, objective technical review using these exact 4 section headings:',
    '1. **Correctness**',
    '2. **Time & Space Complexity**',
    '3. **Code Quality**',
    '4. **Improvement Suggestions**',
    'Keep each section brief (2-4 bullet points or short sentences).',
  ].join('\n');
};

async function reviewWithGemini(prompt) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 700,
        },
      }),
    });

    if (!response.ok) {
      throw new Error(`Gemini API HTTP ${response.status}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || '')
      .join('')
      .trim();

    if (!text) {
      throw new Error('Gemini returned an empty response.');
    }

    return text;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function reviewWithOpenAICompatible(prompt) {
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  const apiKey = openAiKey || openRouterKey;
  if (!apiKey) return null;

  const isOpenRouter = !openAiKey && Boolean(openRouterKey);
  const endpoint = isOpenRouter
    ? 'https://openrouter.ai/api/v1/chat/completions'
    : 'https://api.openai.com/v1/chat/completions';
  const model = isOpenRouter
    ? process.env.OPENROUTER_MODEL || 'openai/gpt-4o-mini'
    : process.env.OPENAI_MODEL || 'gpt-4o-mini';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'system',
            content: 'You are a concise, constructive technical interview code reviewer.',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.3,
        max_tokens: 700,
      }),
    });

    if (!response.ok) {
      throw new Error(`AI provider HTTP ${response.status}`);
    }

    const data = await response.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    if (!text) {
      throw new Error('AI provider returned an empty response.');
    }

    return text;
  } finally {
    clearTimeout(timeoutId);
  }
}

function buildStaticFallbackReview({ code, language, latestSubmission, reason }) {
  const source = typeof code === 'string' ? code : '';
  const lines = source.split('\n').filter((line) => line.trim().length > 0);
  const loopMatches = source.match(/\b(for|while)\b/g) || [];
  const hasRecursionHint =
    /function\s+(\w+)[\s\S]*\b\1\s*\(/.test(source) ||
    /def\s+(\w+)[\s\S]*\b\1\s*\(/.test(source);
  const hasErrorHandling = /\b(try|catch|except|throw|throws)\b/.test(source);

  let correctnessNote =
    'No execution run recorded yet. Run the code with sample and edge-case inputs to verify runtime correctness.';
  if (latestSubmission) {
    if (latestSubmission.status === 'ACCEPTED') {
      correctnessNote = `Latest ${latestSubmission.language} execution completed with status ACCEPTED in ${latestSubmission.execTimeMs} ms. Verify edge cases (empty inputs, boundaries, large inputs) via custom stdin.`;
    } else if (latestSubmission.status === 'TIMEOUT') {
      correctnessNote = `Latest execution timed out (${latestSubmission.execTimeMs} ms). Check for infinite loops or high-complexity recursion.`;
    } else {
      correctnessNote = `Latest execution returned ERROR (${latestSubmission.execTimeMs} ms). Review compiler/runtime output before final evaluation.`;
    }
  }

  let complexityNote = 'Unable to infer complexity from an empty snippet.';
  if (lines.length > 0) {
    if (loopMatches.length >= 2) {
      complexityNote = `Detected ${loopMatches.length} loop constructs — verify whether loops are sequential O(n) or nested O(n^2) and consider hash-based lookups if optimization is needed.`;
    } else if (loopMatches.length === 1) {
      complexityNote =
        'Detected a single loop construct, suggesting roughly linear O(n) iteration assuming constant-time inner operations.';
    } else if (hasRecursionHint) {
      complexityNote =
        'Detected recursive call pattern — verify base cases and stack space complexity O(depth), or apply memoization if subproblems overlap.';
    } else {
      complexityNote =
        'No explicit loops detected; likely constant-time O(1) operations aside from built-in library calls.';
    }
  }

  const qualityNote =
    lines.length === 0
      ? 'Editor currently contains no executable statements.'
      : `Submitted ${lines.length} non-empty lines in ${language}. ${
          hasErrorHandling
            ? 'Includes explicit error-handling constructs.'
            : 'Consider adding input validation or guard clauses for invalid/edge inputs.'
        }`;

  const suggestions = [
    'Test boundary cases (empty input, single element, negative/duplicate values) in STDIN.',
    'Add clear variable names and brief comments explaining non-obvious invariants.',
    reason
      ? `Note: Generated via offline heuristic analyzer (${reason}). Add GEMINI_API_KEY, OPENAI_API_KEY, or OPENROUTER_API_KEY in server/.env for LLM-powered reviews.`
      : 'Note: Generated via offline heuristic analyzer. Add GEMINI_API_KEY, OPENAI_API_KEY, or OPENROUTER_API_KEY in server/.env for LLM-powered reviews.',
  ]
    .map((s) => `- ${s}`)
    .join('\n');

  return [
    '**Correctness**',
    correctnessNote,
    '',
    '**Time & Space Complexity**',
    complexityNote,
    '',
    '**Code Quality**',
    qualityNote,
    '',
    '**Improvement Suggestions**',
    suggestions,
  ].join('\n');
}

/**
 * Generate a structured code review summary using Gemini, OpenAI/OpenRouter, or heuristic fallback.
 */
export async function generateCodeReview({ code, language, latestSubmission, roomTitle }) {
  const prompt = buildReviewPrompt({ code, language, latestSubmission, roomTitle });
  let failureReason = '';

  try {
    const geminiReview = await reviewWithGemini(prompt);
    if (geminiReview) return geminiReview;
  } catch (error) {
    failureReason = error.message;
    console.warn(`[AIReviewer] Gemini failed (${error.message}). Trying fallback...`);
  }

  try {
    const openAiReview = await reviewWithOpenAICompatible(prompt);
    if (openAiReview) return openAiReview;
  } catch (error) {
    failureReason = failureReason || error.message;
    console.warn(`[AIReviewer] OpenAI/OpenRouter failed (${error.message}). Using static fallback...`);
  }

  return buildStaticFallbackReview({
    code,
    language,
    latestSubmission,
    reason: failureReason,
  });
}
