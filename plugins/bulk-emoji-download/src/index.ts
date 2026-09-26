import { findByProps, findByStoreName } from "@vendetta/metro";
import { registerCommand } from "@vendetta/commands";
import { ReactNative as RN } from "@vendetta/metro/common";
import { showToast } from "@vendetta/ui/toasts";
import { getAssetIDByName } from "@vendetta/ui/assets";
import { zipSync } from "fflate";

let commandUnregister: (() => void) | null = null;
let messageCommandUnregister: (() => void) | null = null;

const BASE64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const base64ToUint8Array = (base64: string): Uint8Array => {
  const clean = base64.replace(/[^A-Za-z0-9+/]/g, "");
  const byteLength = Math.floor((clean.length * 3) / 4) - (clean.endsWith("==") ? 2 : clean.endsWith("=") ? 1 : 0);
  const bytes = new Uint8Array(byteLength);
  let byteIndex = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i]);
    const c2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c3 = BASE64_CHARS.indexOf(clean[i + 2]);
    const c4 = BASE64_CHARS.indexOf(clean[i + 3]);
    if (byteIndex < byteLength) bytes[byteIndex++] = (c1 << 2) | (c2 >> 4);
    if (byteIndex < byteLength) bytes[byteIndex++] = ((c2 & 0xf) << 4) | (c3 >> 2);
    if (byteIndex < byteLength) bytes[byteIndex++] = ((c3 & 0x3) << 6) | (c4 & 0x3f);
  }
  return bytes;
};

const uint8ArrayToBase64 = (bytes: Uint8Array): string => {
  let result = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    result += BASE64_CHARS[b1 >> 2];
    result += BASE64_CHARS[((b1 & 0x3) << 4) | (b2 >> 4)];
    result += i + 1 < bytes.length ? BASE64_CHARS[((b2 & 0xf) << 2) | (b3 >> 6)] : "=";
    result += i + 2 < bytes.length ? BASE64_CHARS[b3 & 0x3f] : "=";
  }
  return result;
};

const fetchAsBase64 = (url: string): Promise<string> => fetch(url)
  .then((resp) => resp.blob())
  .then((blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  }))
  .then((dataUrl) => dataUrl.split(",")[1]);

const getFileManager = (): any => {
  try {
    const mod = findByProps("writeFile", "moveFile");
    if (mod?.writeFile) return mod;
  } catch (_) {}
  return null;
};

const downloadEmojiList = async (emojis: any[], archiveName: string, label: string) => {
  const unique = new Map<string, any>();
  for (const emoji of emojis) {
    if (emoji?.id) unique.set(String(emoji.id), emoji);
  }
  const list = [...unique.values()];

  if (!list.length) {
    showToast(`No custom emojis found ${label}`, getAssetIDByName("ic_close_16px"));
    return;
  }

  showToast(`Downloading ${list.length} emojis...`, getAssetIDByName("ic_download_24px"));
  const files: Record<string, Uint8Array> = {};
  let successCount = 0;

  for (const emoji of list) {
    try {
      const ext = emoji.animated ? "gif" : "png";
      const url = `https://cdn.discordapp.com/emojis/${emoji.id}.${ext}`;
      const base64 = await fetchAsBase64(url);
      const safeName = String(emoji.name || emoji.id).replace(/[^a-zA-Z0-9_-]/g, "_");
      files[`${safeName}_${emoji.id}.${ext}`] = base64ToUint8Array(base64);
      successCount++;
    } catch (_) {}
  }

  if (!successCount) {
    showToast("Couldn't download any emojis", getAssetIDByName("ic_close_16px"));
    return;
  }

  try {
    const zipBytes = zipSync(files);
    const zipBase64 = uint8ArrayToBase64(zipBytes);
    const FileManager = getFileManager();
    if (!FileManager) {
      showToast("Couldn't find the file-writing function on this build", getAssetIDByName("ic_close_16px"));
      return;
    }

    const filename = `${archiveName}.zip`;
    const relativePath = `emoji_downloads/${filename}`;
    await FileManager.writeFile("cache", relativePath, zipBase64, "base64");

    let appDir = "";
    try {
      const AppDirModule = findByProps("getAppDir");
      appDir = AppDirModule?.getAppDir?.() || "";
    } catch (_) {}

    const fullPath = `${appDir}cache/${relativePath}`;
    const fileUri = fullPath.startsWith("file://") ? fullPath : `file://${fullPath}`;

    showToast("Uploading zip...", getAssetIDByName("ic_download_24px"));
    let publicUrl: string;
    try {
      const formData = new FormData();
      formData.append("reqtype", "fileupload");
      formData.append("fileToUpload", { uri: fileUri, type: "application/zip", name: filename } as any);
      const uploadResp = await fetch("https://catbox.moe/user/api.php", { method: "POST", body: formData as any });
      const uploadText = (await uploadResp.text()).trim();
      if (!uploadText.startsWith("http")) throw new Error(uploadText || "upload failed");
      publicUrl = uploadText;
    } catch (e: any) {
      showToast(`Couldn't upload zip: ${String(e?.message || e)}`, getAssetIDByName("ic_close_16px"));
      return;
    }

    try {
      const MediaManager = findByProps("MediaManager")?.MediaManager || RN?.NativeModules?.MediaManager;
      if (!MediaManager?.downloadMediaAsset) throw new Error("MediaManager not found");
      await MediaManager.downloadMediaAsset(publicUrl, 0);
      showToast(`Downloaded ${successCount}/${list.length} emojis to Downloads`, getAssetIDByName("ic_check"));
    } catch (e: any) {
      showToast(`Uploaded, but couldn't trigger download: ${String(e?.message || e)}. Link: ${publicUrl}`, getAssetIDByName("ic_close_16px"));
    }
  } catch (e: any) {
    showToast(`Failed to build zip: ${String(e?.message || e)}`, getAssetIDByName("ic_close_16px"));
  }
};

const downloadAllServerEmojis = async (guildId: string, guildName: string) => {
  const EmojiStore = findByStoreName("EmojiStore");
  const emojis = EmojiStore?.getGuilds?.()[guildId]?.emojis ?? [];
  await downloadEmojiList(emojis, `${String(guildName || guildId).replace(/[^a-zA-Z0-9_-]/g, "_")}_emojis`, "in this server");
};

const collectStrings = (value: any, out: string[], seen: Set<any>) => {
  if (value == null) return;
  if (typeof value === "string") {
    out.push(value);
    return;
  }
  if (typeof value !== "object" || seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out, seen);
  } else {
    for (const key of Object.keys(value)) {
      // Ignore URLs and other huge/non-text objects; embed text is what we need.
      const item = value[key];
      if (typeof item === "string") out.push(item);
      else if (item && typeof item === "object") collectStrings(item, out, seen);
    }
  }
};

const extractMessageEmojis = (message: any) => {
  const strings: string[] = [];
  // Search the entire message object, not only embeds. This catches custom
  // emoji in normal message content as well as embed fields, components, etc.
  collectStrings(message, strings, new Set());

  // Discord custom emoji markup: <:name:id> and <a:name:id>
  const regex = /<(a?):([\w~\-+]+):(\d{15,25})>/g;
  const found = new Map<string, any>();
  for (const text of strings) {
    let match: RegExpExecArray | null;
    regex.lastIndex = 0;
    while ((match = regex.exec(text))) {
      const animated = match[1] === "a";
      const name = match[2];
      const id = match[3];
      // If the same emoji appears multiple times, keep it only once. If it
      // appears animated anywhere, prefer the animated version.
      const previous = found.get(id);
      found.set(id, {
        id,
        name,
        animated: animated || previous?.animated === true
      });
    }
  }
  return [...found.values()];
};

const downloadEmojisFromMessage = async (messageId: string, channelId: string) => {
  const MessageStore = findByStoreName("MessageStore");
  const message = MessageStore?.getMessage?.(channelId, messageId);
  if (!message) {
    showToast("Couldn't find that message in the current channel", getAssetIDByName("ic_close_16px"));
    return;
  }

  const emojis = extractMessageEmojis(message);
  const archiveName = `message_${messageId}_emojis`;
  await downloadEmojiList(emojis, archiveName, "in that message");
};

export default {
  onLoad: () => {
    try {
      commandUnregister = registerCommand({
        name: "downloademojis",
        description: "Download all custom emojis in this server as a zip file",
        applicationId: "-1",
        execute: (_args: any[], ctx: any) => {
          try {
            const SelectedGuildStore = findByStoreName("SelectedGuildStore");
            const GuildStore = findByStoreName("GuildStore");
            const guildId = ctx?.guild?.id || SelectedGuildStore?.getGuildId?.();
            if (!guildId) {
              showToast("Run this in a server channel, not a DM", getAssetIDByName("ic_close_16px"));
              return;
            }
            const guild = GuildStore?.getGuild?.(guildId);
            downloadAllServerEmojis(guildId, guild?.name || guildId);
          } catch (e: any) {
            showToast(`Error: ${String(e?.message || e)}`, getAssetIDByName("ic_close_16px"));
          }
        }
      });

      const registerMessageCommand = registerCommand({
        name: "downloadmessageemoji",
        description: "Download all custom emojis contained in a message by message ID",
        applicationId: "-1",
        options: [
          {
            name: "message_id",
            description: "The ID of the message containing the emojis",
            type: 3,
            required: true
          }
        ],
        execute: (args: any[], ctx: any) => {
          try {
            const messageId = String(args?.find((a: any) => a?.name === "message_id")?.value || args?.[0]?.value || "").trim();
            if (!/^\d{15,25}$/.test(messageId)) {
              showToast("Enter a valid Discord message ID", getAssetIDByName("ic_close_16px"));
              return;
            }
            const channelId = ctx?.channel?.id;
            if (!channelId) {
              showToast("Run this command in the channel containing the message", getAssetIDByName("ic_close_16px"));
              return;
            }
            downloadEmojisFromMessage(messageId, channelId);
          } catch (e: any) {
            showToast(`Error: ${String(e?.message || e)}`, getAssetIDByName("ic_close_16px"));
          }
        }
      });

      messageCommandUnregister = registerMessageCommand;
    } catch (e) {
      // Never prevent the plugin from loading if command registration changes.
    }
  },
  onUnload: () => {
    if (commandUnregister) { try { commandUnregister(); } catch (_) {} commandUnregister = null; }
    if (messageCommandUnregister) { try { messageCommandUnregister(); } catch (_) {} messageCommandUnregister = null; }
  }
};
