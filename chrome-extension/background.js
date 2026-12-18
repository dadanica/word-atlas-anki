const DECK = "雅思｜阅读采集";
const MODEL = "阅读摘录（单面）";
const CARD_CSS = `.card { font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; font-size: 18px; line-height: 1.65; text-align: left; padding: 28px; color: #ece8df; background: #141b2b; } .reading-card { max-width: 860px; margin: 0 auto; } .reading-label { color: #e78a69; font-size: 12px; font-weight: 700; letter-spacing: .14em; margin: 0 0 8px; } .reading-en { font-size: 23px; line-height: 1.5; font-weight: 600; margin: 0 0 22px; } .reading-zh { color: #d1d4dd; border-left: 3px solid #e78a69; padding-left: 15px; margin: 0 0 26px; } .reading-phrases { width: 100%; border-collapse: collapse; border: 1px solid #374155; border-radius: 10px; overflow: hidden; font-size: 16px; } .reading-phrases th { padding: 10px 14px; background: #233048; color: #c9d1dc; font-size: 13px; text-align: left; } .reading-phrases td { width: 50%; padding: 10px 14px; border-top: 1px solid #374155; vertical-align: top; } .reading-phrases td:first-child { color: #f4e7d3; font-weight: 600; } .reading-phrases td:last-child { color: #c2cad6; }`;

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
  let parts = clean.split(/\n+|\s{2,}/).map((s) => s.trim().replace(/^[-•]\s*/, "")).filter(Boolean);
  if (parts.length < 2) {
    const match = clean.match(/^(.+?[.!?])\s+([\u3400-\u9fff].+?[。！？])\s*(.*)$/s);
    if (match) parts = [match[1], match[2], ...match[3].split(/\s{2,}/).filter(Boolean)];
  }
  const english = parts[0]?.replace(/^\d+\.\s*/, "") || "";
  const translation = /^[\u3400-\u9fff]/.test(parts[1] || "") ? parts[1] : "";
  const phrases = parts.slice(translation ? 2 : 1);
  const rows = phrases.map((part) => {
    const i = part.search(/[：:]/);
    return i > 0 ? `<tr><td>${escapeHtml(part.slice(0, i).trim())}</td><td>${escapeHtml(part.slice(i + 1).trim())}</td></tr>` : `<tr><td>${escapeHtml(part)}</td><td></td></tr>`;
  }).join("");
  return `<div class="reading-card"><p class="reading-label">READING NOTE</p><p class="reading-en">${escapeHtml(english)}</p>${translation ? `<p class="reading-zh">${escapeHtml(translation)}</p>` : ""}${rows ? `<table class="reading-phrases"><thead><tr><th>词组 / 表达</th><th>中文释义</th></tr></thead><tbody>${rows}</tbody></table>` : ""}</div>`;
}

async function notify(message, success) {
  await chrome.notifications.create({ type: "basic", iconUrl: "icon-128.png", title: success ? "Anki 句子采集" : "加入 Anki 失败", message });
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
        toast.style.cssText = `display:flex;align-items:center;gap:12px;max-width:min(480px,80vw);padding:18px 24px;border-radius:16px;background:${ok ? "#173d30" : "#542b2b"};color:white;border:1px solid ${ok ? "#54c59a" : "#ff8d82"};box-shadow:0 18px 50px #0009;font:600 18px/1.4 -apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;text-align:left`;
        const icon = document.createElement("span");
        icon.textContent = ok ? "✓" : "!";
        icon.style.cssText = "display:grid;place-items:center;flex:none;width:32px;height:32px;border-radius:50%;background:#ffffff30;font-size:23px";
        const label = document.createElement("span");
        label.textContent = text;
        toast.append(icon, label);
        shadow.append(toast);
        (document.body || document.documentElement).append(host);
        setTimeout(() => host.remove(), 3500);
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
  await anki("updateModelStyling", { model: { name: MODEL, css: CARD_CSS } });
  await anki("updateModelTemplates", { model: { name: MODEL, templates: { 阅读摘录: { Front: "{{内容}}", Back: "{{内容}}" } } } });
  await anki("createDeck", { deck: DECK });
  try {
    await anki("addNote", { note: { deckName: DECK, modelName: MODEL, fields: { 内容: cardHtml(text) }, tags: ["reading", "sentence"], options: { allowDuplicate: false } } });
    return "已成功添加到「雅思｜阅读采集」";
  } catch (error) {
    if (/duplicate|重复/i.test(error.message || "")) return "这段内容已经在 Anki 中";
    else throw error;
  }
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== "sentence-card") return;
  try {
    const message = await addSelection(info.selectionText || "");
    await showStatus(tab?.id, message, true);
  } catch (error) {
    await showStatus(tab?.id, `添加失败：${error.message || String(error)}`, false);
  }
});

chrome.action.onClicked.addListener(() => {
  chrome.notifications.create({
    type: "basic",
    iconUrl: "icon-128.png",
    title: "Anki 句子采集",
    message: "请在网页中选中文字，然后右键选择“直接加入 Anki 句子卡”",
  });
});
