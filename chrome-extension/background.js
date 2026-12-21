const DECK = "雅思｜阅读采集";
const MODEL = "阅读摘录（单面）";
const CARD_CSS = `.card { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; font-size: 18px; line-height: 1.65; text-align: left; padding: 28px; color: #ece8df; background: #141b2b; } .reading-card { max-width: 860px; margin: 0 auto; } .reading-label { color: #e78a69; font-size: 12px; font-weight: 700; letter-spacing: .14em; margin: 0 0 8px; } .reading-section-title { color: #e78a69; font-size: 14px; font-weight: 700; margin: 26px 0 10px; } .reading-en { font-size: 23px; line-height: 1.5; font-weight: 600; margin: 0 0 16px; } .reading-zh { color: #d1d4dd; border-left: 3px solid #e78a69; padding-left: 15px; margin: 0 0 22px; } .reading-intro { color: #d1d4dd; margin: 0 0 12px; } .reading-phrases { width: 100%; border-collapse: collapse; border: 1px solid #374155; border-radius: 10px; overflow: hidden; font-size: 16px; } .reading-phrases th { padding: 10px 14px; background: #233048; color: #c9d1dc; font-size: 13px; text-align: left; } .reading-phrases td { width: 50%; padding: 10px 14px; border-top: 1px solid #374155; vertical-align: top; } .reading-phrases td:first-child { color: #f4e7d3; font-weight: 600; } .reading-phrases td:last-child { color: #c2cad6; }`;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: "sentence-card", title: "直接加入 Anki 句子卡", contexts: ["selection"] });
});

async function anki(action, params = {}) {
  const response = await fetch("http://127.0.0.1:5188/anki", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, version: 6, params }),
  });
  if (!response.ok) throw new Error("无法连接本机词光服务或 AnkiConnect");
  const payload = await response.json();
  if (payload.error) throw new Error(payload.error);
  return payload.result;
}

const escapeHtml = (value) => value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function cardHtml(text) {
  const clean = text.replace(/\r/g, "").replace(/\*\*/g, "").trim();
  const headings = /^(题干及翻译|原文及翻译)$/;
  const blocks = clean.split(/\n+|\s{2,}/).flatMap((part) => {
    const value = part.trim().replace(/^[-•]\s*/, "");
    const match = value.match(/^(.*?)(题干及翻译|原文及翻译)$/);
    return match && match[1].trim() ? [match[1].trim(), match[2]] : [value];
  }).filter(Boolean);
  const items = [];
  for (const block of blocks) {
    if (headings.test(block)) {
      items.push({ type: "heading", text: block });
      continue;
    }
    // A colon in a long English sentence is punctuation, not a vocabulary pair.
    const phrasePieces = block.split(/(?<=[\u3400-\u9fff。！？])\s+(?=[A-Za-z][^：:\n]{0,50}[：:])/u);
    if (phrasePieces.length > 1) {
      for (const piece of phrasePieces) items.push(...parseReadingBlock(piece));
    } else {
      items.push(...parseReadingBlock(block));
    }
  }
  // A copied translation can wrap onto another line. Keep consecutive Chinese
  // lines together instead of allowing a continuation to become a table row.
  const mergedItems = [];
  for (const item of items) {
    const previous = mergedItems[mergedItems.length - 1];
    if (item.type === "chinese" && previous?.type === "chinese") {
      previous.text += ` ${item.text}`;
    } else {
      mergedItems.push({ ...item });
    }
  }
  let body = "";
  let rows = [];
  const flushRows = () => {
    if (!rows.length) return;
    body += `<table class="reading-phrases"><thead><tr><th>词组 / 表达</th><th>中文释义</th></tr></thead><tbody>${rows.join("")}</tbody></table>`;
    rows = [];
  };
  for (const item of mergedItems) {
    if (item.type === "phrase") {
      rows.push(`<tr><td>${escapeHtml(item.term)}</td><td>${escapeHtml(item.meaning)}</td></tr>`);
      continue;
    }
    flushRows();
    if (item.type === "heading") body += `<h3 class="reading-section-title">${escapeHtml(item.text)}</h3>`;
    else body += `<p class="${item.type === "english" ? "reading-en" : "reading-zh"}">${escapeHtml(item.type === "chinese" ? item.text.replace(/^翻译[：:]\s*/, "") : item.text)}</p>`;
  }
  flushRows();
  return `<div class="reading-card"><p class="reading-label">READING NOTE</p>${body}</div>`;
}

function parseReadingBlock(block) {
  const value = block.trim().replace(/^\d+\.\s*/, "");
  // Grammar notes are prose, even when a copied line contains English words.
  if (/^(主语|谓语|宾语|定语|状语|现在分词|过去分词|从句)/.test(value)) return [{ type: "chinese", text: value }];
  const colon = value.search(/[：:]/);
  if (colon > 0 && colon < 65 && !/[.!?。！？]/.test(value.slice(0, colon))) {
    const term = value.slice(0, colon).trim();
    const meaning = value.slice(colon + 1).trim();
    if (/^[A-Za-z][A-Za-z\s'’().-]*$/.test(term) && /[\u3400-\u9fff]/.test(meaning) && meaning.length < 120) {
      return [{ type: "phrase", term, meaning }];
    }
  }
  const chinese = value.search(/[\u3400-\u9fff]/);
  if (chinese > 0 && /^[A-Za-z“"'‘]/.test(value)) {
    const english = value.slice(0, chinese).trim();
    const translation = value.slice(chinese).trim();
    if (/^[A-Za-z]/.test(english) && !/[.!?]/.test(english) && english.length < 85 && translation.length < 100) {
      return [{ type: "phrase", term: english, meaning: translation }];
    }
    if (/^[A-Za-z]/.test(english)) return [{ type: "english", text: english }, { type: "chinese", text: translation }];
  }
  return [{ type: chinese === 0 || /^[“"'‘]/.test(value) && chinese > 0 ? "chinese" : "english", text: value }];
}

async function notify(message, success) {
  await chrome.notifications.create({ type: "basic", iconUrl: "icon-128.png", title: success ? "Anki 句子采集" : "Anki 采集未新增", message });
}

async function showStatus(tabId, message, success) {
  if (tabId == null) return notify(message, success);
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      args: [message, success],
      func: (text, ok) => {
        document.getElementById("anki-sentence-status")?.remove();
        const host = document.createElement("div");
        host.id = "anki-sentence-status";
        host.style.cssText = "all:initial;position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2147483647;pointer-events:none";
        const shadow = host.attachShadow({ mode: "closed" });
        const toast = document.createElement("div");
        toast.style.cssText = `display:flex;align-items:center;gap:7px;max-width:min(320px,80vw);padding:8px 12px;border-radius:10px;background:${ok ? "#173d30" : "#542b2b"};color:white;border:1px solid ${ok ? "#54c59a" : "#ff8d82"};box-shadow:0 8px 24px #0007;font:600 13px/1.35 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;text-align:left`;
        const icon = document.createElement("span");
        icon.textContent = ok ? "✓" : "!";
        icon.style.cssText = "display:grid;place-items:center;flex:none;width:19px;height:19px;border-radius:50%;background:#ffffff30;font-size:14px";
        const label = document.createElement("span");
        label.textContent = text;
        toast.append(icon, label);
        shadow.append(toast);
        (document.body || document.documentElement).append(host);
        setTimeout(() => host.remove(), 2500);
      },
    });
  } catch {
    await notify(message, success);
  }
}

chrome.action.setBadgeText({ text: "" });

async function addSelection(text) {
  if (!text.trim()) throw new Error("请先选中要加入的文字");
  const models = await anki("modelNames");
  if (!models.includes(MODEL)) {
    await anki("createModel", {
      modelName: MODEL,
      inOrderFields: ["内容"],
      css: CARD_CSS,
      isCloze: false,
      cardTemplates: [{ Name: "阅读摘录", Front: "{{内容}}", Back: "{{内容}}" }],
    });
  }
  await anki("createDeck", { deck: DECK });
  try {
    const noteId = await anki("addNote", { note: { deckName: DECK, modelName: MODEL, fields: { 内容: cardHtml(text) }, tags: ["reading", "sentence"], options: { allowDuplicate: false } } });
    if (!noteId) throw new Error("Anki 没有返回卡片编号，请检查牌组");
    return { message: `已添加到「雅思｜阅读采集」 · #${noteId}`, success: true, noteId };
  } catch (error) {
    if (/duplicate|重复/i.test(error.message || "")) return { message: "这段内容已经在 Anki 中，本次没有新增", success: false };
    else throw error;
  }
}

async function recordResult(result) {
  const entry = { ...result, time: new Date().toISOString() };
  await chrome.storage.local.set({ lastCapture: entry });
  await chrome.action.setBadgeText({ text: result.success ? "✓" : "!" });
  await chrome.action.setBadgeBackgroundColor({ color: result.success ? "#2c916d" : "#c45542" });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "sentence-card") return;
  let result;
  try {
    result = await addSelection(info.selectionText || "");
  } catch (error) {
    result = { message: `添加失败：${error.message || String(error)}`, success: false };
  }
  try { await recordResult(result); } catch (error) { console.error("无法保存采集状态", error); }
  await showStatus(tab?.id, result.message, result.success);
});

chrome.action.onClicked.addListener(async () => {
  const { lastCapture } = await chrome.storage.local.get("lastCapture");
  chrome.notifications.create({
    type: "basic",
    iconUrl: "icon-128.png",
    title: "Anki 句子采集",
    message: lastCapture ? `最近一次：${lastCapture.message}` : "请在网页中选中文字，然后右键选择“直接加入 Anki 句子卡”",
  });
});
