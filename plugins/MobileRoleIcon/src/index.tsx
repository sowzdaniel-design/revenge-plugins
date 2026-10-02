import { patcher, metro, utils } from "@vendetta";
import { React, ReactNative as RN, RestAPI } from "@vendetta/metro/common";
import { showCustomAlert } from "@vendetta/ui/alerts";
import { showToast } from "@vendetta/ui/toasts";

const patches: (() => void)[] = [];
const UNICODE = [
"😀","😃","😄","😁","😆","😅","😂","🤣","😊","😇","🙂","🙃","😉","😌","😍","🥰","😘","😗","😙","😚","😋","😛","😝","😜","🤪","🤨","🧐","🤓","😎","🥳","🤩","😏","😒","😞","😔","😟","😕","🙁","☹️","😣","😖","😫","😩","🥺","😢","😭","😤","😠","😡","🤬","🤯","😳","🥵","🥶","😱","😨","😰","😥","😓","🤗","🤔","🫡","🤭","🤫","🤥","😶","😐","😑","😬","🙄","😯","😦","😧","😮","😲","🥱","😴","🤤","😪","😵","🤐","🥴","🤢","🤮","🤧","😷","🤒","🤕","🤑","🤠","😈","👿","👹","👺","🤡","💩","👻","💀","☠️","👽","👾","🤖","🎃","😺","😸","😹","😻","😼","😽","🙀","😿","😾","🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🙈","🙉","🙊","🐔","🐧","🐦","🐤","🦄","🐝","🦋","🐌","🐞","🐢","🐍","🦎","🦖","🦕","🐙","🦑","🦀","🐠","🐟","🐡","🦈","🐬","🐳","🐋","🐊","🐅","🐆","🦓","🦍","🐘","🦒","🐕","🐈","🐓","🦜","🦢","🌸","🌹","🌺","🌻","🌼","🌷","🌱","🌲","🌳","🌴","🌵","🍀","🍁","🍂","🍃","🍎","🍊","🍋","🍉","🍇","🍓","🫐","🍒","🍑","🍍","🥝","🍅","🥑","🍕","🍔","🍟","🌭","🍿","🍩","🍪","🎂","🍰","🍫","🍭","🍺","🍻","☕","🧃","⚽","🏀","🏈","⚾","🎾","🏆","🎮","🎯","🎲","🎵","🎶","🔥","✨","⭐","🌟","💫","💥","💯","❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","❣️","💕","💞","💓","💗","💖","💘","💝","💟","👍","👎","👏","🙌","🫶","🙏","💪","👀","👋","🤝","✌️","🤞","🤟","🤘","👌","☝️","👆","👇","👉","👈","✍️","💅","💎","👑","🎉","🎊","🚀","🌎","🌙","☀️","☁️","⚡","❄️","☃️","☔","☮️","☯️","♻️","⚠️","❌","⭕","✔️","➕","➖","❗","❓","‼️","⁉️","🔴","🟠","🟡","🟢","🔵","🟣","⚫","⚪","🟤"
];

function getRole(value: any, seen = new Set<any>()): any {
    if (!value || typeof value !== "object" || seen.has(value)) return null;
    seen.add(value);
    if (value.id && (value.name !== undefined) && (value.permissions !== undefined || value.position !== undefined || value.managed !== undefined || value.color !== undefined || value.icon !== undefined || value.unicode_emoji !== undefined)) return value;
    for (const k of Object.keys(value)) {
        if (["children", "props", "role", "selectedRole", "initialRole", "data"].includes(k) || k === "roles") {
            const r = getRole(value[k], seen);
            if (r) return r;
        }
    }
    return null;
}

function getText(node: any, seen = new Set<any>()): string {
    if (node == null || seen.has(node)) return "";
    if (typeof node === "string") return node;
    if (typeof node !== "object") return "";
    seen.add(node);
    let out = "";
    if (typeof node.props?.children === "string") out += node.props.children;
    else if (Array.isArray(node.props?.children)) out += node.props.children.map((x: any) => getText(x, seen)).join(" ");
    else if (node.props?.children) out += getText(node.props.children, seen);
    if (Array.isArray(node.children)) out += node.children.map((x: any) => getText(x, seen)).join(" ");
    return out;
}

function findRoleIconRow(node: any, seen = new Set<any>()): any {
    if (!node || typeof node !== "object" || seen.has(node)) return null;
    seen.add(node);
    const p = node.props;
    const text = getText(node);
    if (text.toLowerCase().includes("role icon") && (p?.onPress || p?.onClick)) return node;
    if (p?.children) {
        const r = findRoleIconRow(p.children, seen);
        if (r) return r;
    }
    return null;
}

async function emojiImageData(id: string, animated: boolean): Promise<string> {
    const ext = animated ? "gif" : "png";
    const res = await fetch(`https://cdn.discordapp.com/emojis/${id}.${ext}?size=64`);
    if (!res.ok) throw new Error("Couldn't download that emoji");
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
    return `data:image/${ext};base64,${btoa(binary)}`;
}

async function setRoleIcon(role: any, emoji: any) {
    const guildId = role.guild_id ?? role.guildId;
    if (!guildId || !role.id) throw new Error("Couldn't determine the role");
    if (emoji.custom) {
        if (emoji.animated) throw new Error("Animated emojis can't be role icons");
        const icon = await emojiImageData(emoji.id, false);
        await RestAPI.patch({ url: `/guilds/${guildId}/roles/${role.id}`, body: { icon, unicode_emoji: null } });
    } else {
        await RestAPI.patch({ url: `/guilds/${guildId}/roles/${role.id}`, body: { icon: null, unicode_emoji: emoji.value } });
    }
}

function getGuildEmojis(role: any): any[] {
    try {
        const store = metro.findByProps("getGuild") as any;
        const guild = store?.getGuild?.(role.guild_id ?? role.guildId);
        const emojis = guild?.emojis ?? [];
        return emojis.filter((e: any) => e && e.id && e.name && !e.animated).map((e: any) => ({ custom: true, id: e.id, name: e.name, animated: !!e.animated }));
    } catch { return []; }
}

function EmojiPicker({ role, onClose }: { role: any; onClose: () => void }) {
    const [busy, setBusy] = React.useState(false);
    const [tab, setTab] = React.useState<"unicode" | "custom">("unicode");
    const custom = React.useMemo(() => getGuildEmojis(role), [role]);
    const items = tab === "unicode" ? UNICODE : custom;
    const choose = async (emoji: any) => {
        if (busy) return;
        setBusy(true);
        try { await setRoleIcon(role, emoji); showToast("Role icon updated"); onClose(); }
        catch (e: any) { showToast(e?.message ?? "Failed to update role icon"); setBusy(false); }
    };
    return <RN.View style={{ backgroundColor: "#111214", borderRadius: 16, padding: 16, maxHeight: "80%" }}>
        <RN.Text style={{ color: "white", fontSize: 20, fontWeight: "700", marginBottom: 12 }}>Choose role icon</RN.Text>
        <RN.View style={{ flexDirection: "row", marginBottom: 10 }}>
            <RN.TouchableOpacity onPress={() => setTab("unicode")} style={{ flex: 1, padding: 10, backgroundColor: tab === "unicode" ? "#5865F2" : "#2B2D31", borderRadius: 8, marginRight: 5 }}><RN.Text style={{ color: "white", textAlign: "center" }}>Emoji</RN.Text></RN.TouchableOpacity>
            <RN.TouchableOpacity onPress={() => setTab("custom")} style={{ flex: 1, padding: 10, backgroundColor: tab === "custom" ? "#5865F2" : "#2B2D31", borderRadius: 8, marginLeft: 5 }}><RN.Text style={{ color: "white", textAlign: "center" }}>Server emoji</RN.Text></RN.TouchableOpacity>
        </RN.View>
        <RN.FlatList data={items} numColumns={7} keyExtractor={(x: any, i: number) => x.custom ? x.id : `${x.value}-${i}`} renderItem={({ item }: any) => <RN.TouchableOpacity disabled={busy} onPress={() => choose(item)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            {item.custom ? <RN.Image source={{ uri: `https://cdn.discordapp.com/emojis/${item.id}.png?size=64` }} style={{ width: 30, height: 30 }} /> : <RN.Text style={{ fontSize: 27 }}>{item}</RN.Text>}
        </RN.TouchableOpacity>} />
        <RN.TouchableOpacity onPress={onClose} style={{ marginTop: 10, padding: 12 }}><RN.Text style={{ color: "#B5BAC1", textAlign: "center" }}>Cancel</RN.Text></RN.TouchableOpacity>
    </RN.View>;
}

function patchComponent(mod: any, key: string) {
    const fn = mod?.[key];
    if (typeof fn !== "function") return false;
    try {
        const un = patcher.after("default", { [key]: fn }, (_args: any, res: any) => res);
        if (typeof un === "function") patches.push(un);
        return true;
    } catch { return false; }
}

export default {
    onLoad: () => {
        const candidates = metro.findAll((m: any) => {
            try {
                return typeof m?.default === "function" && /Role icon|role icon|You can edit this on desktop/i.test(String(m.default));
            } catch { return false; }
        });

        for (const mod of candidates) {
            try {
                const un = patcher.after("default", mod, (args: any[], res: any) => {
                    const row = findRoleIconRow(res);
                    if (!row) return res;
                    const role = getRole(args?.[0]) ?? getRole(args?.[1]);
                    if (!role) return res;
                    const original = row.props?.onPress ?? row.props?.onClick;
                    if (typeof original !== "function" || row.props?.__mobileRoleIconPatched) return res;
                    const handler = () => showCustomAlert(EmojiPicker, {
                        role,
                        onClose: () => {
                            try {
                                const Alerts = metro.findByProps("openLazy", "close") as any;
                                Alerts?.close?.();
                            } catch {}
                        },
                    });
                    row.props.__mobileRoleIconPatched = true;
                    if (row.props.onPress) row.props.onPress = handler;
                    else row.props.onClick = handler;
                    return res;
                });
                if (typeof un === "function") patches.push(un);
            } catch {}
        }
    },
    onUnload: () => patches.splice(0).forEach(u => { try { u(); } catch {} }),
};
