const GROQ_ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions';
const GROQ_MODEL = 'openai/gpt-oss-20b';
const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent';

const callLLM = async (prompt, timeoutMs = 12000) => {
  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(GROQ_ENDPOINT, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${groqKey}`
        },
        body: JSON.stringify({
          model: GROQ_MODEL,
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2,
          max_tokens: 350
        })
      });
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) {
          console.log(`[Friday LLM] Responded via Groq (${GROQ_MODEL})`);
          return String(text).trim();
        }
      }
    } catch {
      // Fall through to Gemini if configured
    } finally {
      clearTimeout(timer);
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (!geminiKey) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'X-goog-api-key': geminiKey
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 512,
          thinkingConfig: { thinkingBudget: 0 }
        }
      })
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (text) {
      console.log(`[Friday LLM] Responded via Gemini (${data?.modelVersion || 'gemini-flash'})`);
      return String(text).trim();
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Use Groq / Gemini to understand typos, Thanglish, or ambiguous EMS queries into structured intent JSON.
 */
export const classifyQueryWithGemini = async (rawMsg, staffNames = []) => {
  const prompt = `You are an intent classifier for an Employee Management System (EMS) desk assistant named Friday.
Given the user's message, map it to ONE of these intents:
- attendance (staff check-in/out, absent, present, late, leave, date)
- leads (marketing leads, follow-ups, overdue, direct visit, forwards, calling numbers)
- billing (invoices, quotations, payments, dues, INVxxx, QTNxxx)
- stoves (stove models M1-M14, dosa tawa, prices)
- shipping (courier rate, Shiprocket, pincode, delivery charge)
- employees_directory (staff list, birthdays, blood groups, recent joiners)
- approvals (leave/expense/regularization approvals)
- payslips (salary, payslip)
- summary (company today summary, digest)
- meta_identity (who are you, name, what can you do)
- general (conversational, drafting WhatsApp message, or general question)

Known staff names: ${staffNames.slice(0, 30).join(', ')}

User message: "${rawMsg}"

Respond ONLY with valid JSON (no markdown):
{"intent":"...","employeeName":null,"invoiceNumber":null,"pincode":null,"stoveCode":null}`;

  const raw = await callLLM(prompt, 12000);
  if (!raw) return null;
  try {
    const cleaned = raw.replace(/```json|```/gi, '').trim();
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
};

/**
 * Use Groq / Gemini for general/conversational queries or drafting messages as Friday.
 */
export const answerGeneralWithGemini = async (rawMsg, userName = 'User') => {
  const prompt = `You are Friday, a helpful, concise EMS Desk Assistant for a stove & commercial kitchen equipment company.
Rules:
- Never refer to yourself as "AI" or "SM". Your name is Friday.
- Reply in 2-4 crisp, clear sentences.
- Do NOT greet or address "${userName}" (especially if drafting a WhatsApp/customer message, write it directly for the customer, e.g. "Hello," or no greeting).

User message: "${rawMsg}"`;

  return callLLM(prompt, 12000);
};
