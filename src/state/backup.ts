import type { GameState } from "../types";
import { t } from "../i18n";

// Save backup codes: the whole GameState as one pasteable line, for moving a game to another
// device without a server. "GINI2." + base64 of the JSON's UTF-8 bytes + "." + a short
// checksum that catches a code cut off or mangled in transit.
const PREFIX = "GINI2.";
// The original scheme (still decoded, for codes players already saved before this changed):
// non-ASCII escaped to literal \uXXXX text first, so the whole string was plain ASCII going
// into btoa. That inflates every non-ASCII character (any Korean item/dish name, the nickname,
// ...) to 6 ASCII characters before base64 even sees it — base64 itself then blows that up
// further (~8 code characters per original character). Encoding the actual UTF-8 bytes instead
// (PREFIX below) needs only ~4 code characters per Korean character, roughly half the length
// for a typical save.
const PREFIX_LEGACY = "GINI1.";

function checksum(text: string) {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash * 33) ^ text.charCodeAt(i)) >>> 0;
  return hash.toString(36);
}

// btoa/atob only handle Latin1 (one byte per character) — encodeURIComponent/decodeURIComponent
// already know how to turn a JS string into/out of UTF-8 bytes, `unescape`/`escape` just carry
// those bytes through as Latin1 characters so btoa/atob see what they expect. The classic
// UTF-8-safe base64 idiom; no TextEncoder needed.
function toBase64Utf8(text: string) {
  return btoa(unescape(encodeURIComponent(text)));
}
function fromBase64Utf8(body: string) {
  return decodeURIComponent(escape(atob(body)));
}

export function encodeBackup(state: GameState) {
  const body = toBase64Utf8(JSON.stringify(state));
  return `${PREFIX}${body}.${checksum(body)}`;
}

// The state a code holds, or why it can't be used.
export function decodeBackup(code: string): { state: GameState } | { error: string } {
  const trimmed = code.replace(/\s+/g, "");
  const legacy = trimmed.startsWith(PREFIX_LEGACY);
  if (!trimmed.startsWith(PREFIX) && !legacy) return { error: t("기니 키우기 백업 코드가 아니에요.", "That's not a Guinea Life backup code.") };
  const rest = trimmed.slice((legacy ? PREFIX_LEGACY : PREFIX).length);
  const dot = rest.lastIndexOf(".");
  if (dot < 0) return { error: t("코드가 중간에 잘린 것 같아요.", "The code looks like it got cut off partway through.") };
  const body = rest.slice(0, dot);
  if (checksum(body) !== rest.slice(dot + 1))
    return { error: t("코드가 중간에 잘렸거나 바뀐 것 같아요. 다시 복사해 주세요.", "The code looks cut off or altered. Please copy it again.") };
  try {
    // A legacy code's body is already plain ASCII (the old \uXXXX-escaped JSON) straight out
    // of atob — running it through the UTF-8 unwrap on top would mangle it.
    const state = JSON.parse(legacy ? atob(body) : fromBase64Utf8(body)) as GameState;
    if (typeof state.level !== "number" || typeof state.stageNumber !== "number" || !Array.isArray(state.inventory)) {
      return { error: t("세이브 내용을 읽을 수 없어요.", "Couldn't read the save data.") };
    }
    return { state };
  } catch {
    return { error: t("세이브 내용을 읽을 수 없어요.", "Couldn't read the save data.") };
  }
}
