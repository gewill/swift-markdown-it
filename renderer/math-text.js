// Reject ambiguous prices and prose in the tokenizer. Markdown can then
// still parse emphasis, links and later formulas in the original text.
export function looksLikeMath(value, inline) {
  const text = value.trim();
  if (!/[\p{L}\p{N}\\]/u.test(text) || text.includes('`')) return false;
  if (inline && (/^[\d.,% ]+$/.test(text) || text.includes(']('))) return false;
  if (/\\[a-z{}|,;:! \\]/i.test(text)) return true;
  if (/[、。！，：；？]|[a-z]{2}[,.]?\s+[*_]*[a-z]{2}/i.test(text)) return false;
  return !/[a-z]{4,}|[\u3400-\u9fff]/i.test(text) || /[\^_={}+<>|/*±×÷\u2200-\u22ff-]/.test(text);
}
