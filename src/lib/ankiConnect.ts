import type { Entry } from "../atlas/types";

const DECK = "雅思｜词光生词";
const ENDPOINT = "http://127.0.0.1:8765";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[c]!);
}

export async function addToAnki(entry: Entry): Promise<"added" | "duplicate"> {
  const meaning = entry.senses.map((s) => `${s.pos} ${s.zh}`).join("；");
  const examples = entry.ex.slice(0, 2).map((x) =>
    `<p>${escapeHtml(x.en)}<br><small>${escapeHtml(x.zh)}</small></p>`,
  ).join("");
  const back = `<div>${escapeHtml(meaning)}</div><p>${escapeHtml(entry.uk || entry.us)}</p>${examples}`;
  let modelName: string;
  let fields: Record<string, string>;
  try {
    const models = await request<string[]>("modelNames");
    modelName = models.includes("问答题") ? "问答题" : models.includes("Basic") ? "Basic" : "";
    if (!modelName) throw new Error("Anki 缺少问答题模板（Basic）");
    fields = modelName === "问答题" ? { 正面: entry.w, 背面: back } : { Front: entry.w, Back: back };
    await request("createDeck", { deck: DECK });
  } catch {
    throw new Error("请确认 Anki 已打开且 AnkiConnect 插件已启用");
  }
  try {
    await request("addNote", { note: {
      deckName: DECK, modelName, fields,
      tags: ["word-atlas", "ielts"],
      options: { allowDuplicate: false },
    } });
  } catch (error) {
    if (error instanceof Error && /duplicate|重复/i.test(error.message)) return "duplicate";
    throw error;
  }
  return "added";
}

async function request<T>(action: string, params: object = {}): Promise<T> {
  const response = await fetch(ENDPOINT, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, version: 6, params }),
  });
  if (!response.ok) throw new Error(`Anki 连接失败（${response.status}）`);
  const payload = await response.json() as { result: T; error: string | null };
  if (payload.error) throw new Error(payload.error);
  return payload.result;
}
