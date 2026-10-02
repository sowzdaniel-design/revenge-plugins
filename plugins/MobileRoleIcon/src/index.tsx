import { patcher, metro } from "@vendetta";
import { React, ReactNative as RN, RestAPI } from "@vendetta/metro/common";
import { showCustomAlert } from "@vendetta/ui/alerts";
import { showToast } from "@vendetta/ui/toasts";

const unpatches: (() => void)[] = [];
const patched = new WeakSet<object>();

const UNICODE = [
"😀","😃","😄","😁","😆","😅","😂","🤣","😊","😇","🙂","🙃","😉","😌","😍","🥰","😘","😗","😙","😚","😋","😛","😝","😜","🤪","🤨","🧐","🤓","😎","🥳","🤩","😏","😒","😞","😔","😟","😕","🙁","☹️","😣","😖","😫","😩","🥺","😢","😭","😤","😠","😡","🤬","🤯","😳","🥵","🥶","😱","😨","😰","😥","😓","🤗","🤔","🫡","🤭","🤫","🤥","😶","😐","😑","😬","🙄","😯","😦","😧","😮","😲","🥱","😴","🤤","😪","😵","🤐","🥴","🤢","🤮","🤧","😷","🤒","🤕","🤑","🤠","😈","👿","👹","👺","🤡","💩","👻","💀","☠️","👽","👾","🤖","🎃","😺","😸","😹","😻","😼","😽","🙀","😿","😾","🐶","🐱","🐭","🐹","🐰","🦊","🐻","🐼","🐨","🐯","🦁","🐮","🐷","🐸","🐵","🙈","🙉","🙊","🐔","🐧","🐦","🐤","🦄","🐝","🦋","🐌","🐞","🐢","🐍","🦎","🦖","🦕","🐙","🦑","🦀","🐠","🐟","🐡","🦈","🐬","🐳","🐋","🐊","🐅","🐆","🦓","🦍","🐘","🦒","🐕","🐈","🐓","🦜","🦢","🌸","🌹","🌺","🌻","🌼","🌷","🌱","🌲","🌳","🌴","🌵","🍀","🍁","🍂","🍃","🍎","🍊","🍋","🍉","🍇","🍓","🫐","🍒","🍑","🍍","🥝","🍅","🥑","🍕","🍔","🍟","🌭","🍿","🍩","🍪","🎂","🍰","🍫","🍭","☕","⚽","🏀","🏈","⚾","🎾","🏆","🎮","🎯","🎲","🎵","🎶","🔥","✨","⭐","🌟","💫","💥","💯","❤️","🧡","💛","💚","💙","💜","🖤","🤍","🤎","💔","💕","💞","💓","💗","💖","💘","💝","💟","👍","👎","👏","🙌","🫶","🙏","💪","👀","👋","🤝","✌️","🤞","🤟","🤘","👌","☝️","👆","👇","👉","👈","✍️","💅","💎","👑","🎉","🎊","🚀","🌎","🌙","☀️","☁️","⚡","❄️","☔","☮️","☯️","♻️","⚠️","❌","⭕","✔️","➕","➖","❗","❓","‼️","⁉️","🔴","🟠","🟡","🟢","🔵","🟣","⚫","⚪","🟤"
];

function walk(value: any, fn: (v: any) => any, seen = new Set<any>()): any {
    if (value == null || (typeof value !== "object" && typeof value !== "function") || seen.has(value)) return null;
    seen.add(value);
    const hit = fn(value);
    if (hit != null) return hit;
    if (Array.isArray(value)) {
        for (const x of value) { const r = walk(x, fn, seen); if (r != null) return r; }
        return null;
    }
    for (const k of Object.keys(value)) {
        if (k === "_owner" || k === "_store") continue;
        try { const r = walk(value[k], fn, seen); if (r != null) return r; } catch {}
    }
    return null;
}

function findRole(value: any): any {
    return walk(value, v => {
        if (!v || typeof v !== "object" || !v.id) return null;
        if (v.name !== undefined && (v.position !== undefined || v.permissions !== undefined || v.managed !== undefined || v.icon !== undefined || v.unicode_emoji !== undefined)) return v;
        return null;
    });
}

function findGuildId(value: any): string | null {
    return walk(value, v => {
        if (!v || typeof v !== "object") return null;
        return v.guild_id ?? v.guildId ?? v.guildID ?? v.serverId ?? null;
    });
}

function textOf(value: any, seen = new Set<any>()): string {
    if (value == null || seen.has(value)) return "";
    if (typeof value === "string" || typeof value === "number") return String(value);
    if (typeof value !== "object") return "";
    seen.add(value);
    let out = "";
    if (Array.isArray(value)) return value.map(x => textOf(x, seen)).join(" ");
    try {
        if (value.props?.children != null) out += textOf(value.props.children, seen);
        if (value.children != null) out += " " + textOf(value.children, seen);
    } catch {}
    return out;
}

function isRoleIconRow(node: any): boolean {
    const p = node?.props;
    if (!p || (typeof p.onPress !== "function" && typeof p.onClick !== "function")) return false;
    return /role\s*icon/i.test(textOf(node));
}

function transformTree(node: any, role: any, guildId: string | null, seen = new Set<any>()): any {
    if (node == null || typeof node !== "object" || seen.has(node)) return node;
    seen.add(node);
    if (Array.isArray(node)) {
        let changed = false;
        const next = node.map(x => { const y = transformTree(x, role, guildId, seen); changed ||= y !== x; return y; });
        return changed ? next : node;
    }
    if (!node.props || !node.type) return node;

    const props = node.props;
    if (isRoleIconRow(node)) {
        const handler = () => openPicker(role, guildId);
        const nextProps: any = { ...props };
        if (typeof props.onPress === "function") nextProps.onPress = handler;
        if (typeof props.onClick === "function") nextProps.onClick = handler;
        return React.cloneElement(node, nextProps);
    }

    if (props.children == null) return node;
    const nextChildren = transformTree(props.children, role, guildId, seen);
    if (nextChildren === props.children) return node;
    return React.cloneElement(node, { children: nextChildren });
}

async function emojiImageData(id: string): Promise<string> {
    const res = await fetch(`https://cdn.discordapp.com/emojis/${id}.png?size=64`);
    if (!res.ok) throw new Error("Couldn't download that emoji");
    const bytes = new Uint8Array(await res.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
    return `data:image/png;base64,${btoa(binary)}`;
}

function getGuildEmojis(guildId: string | null): any[] {
    if (!guildId) return [];
    try {
        const stores = ["getGuild", "getGuilds", "getGuildById"];
        for (const name of stores) {
            const store = metro.findByProps(name) as any;
            if (!store) continue;
            const guild = name === "getGuilds" ? store.getGuilds?.()[guildId] : store[name]?.(guildId);
            const emojis = guild?.emojis ?? [];
            if (Array.isArray(emojis)) return emojis.filter((e: any) => e?.id && e?.name && !e.animated).map((e: any) => ({ custom: true, id: e.id, name: e.name }));
        }
    } catch {}
    return [];
}

async function setRoleIcon(role: any, guildId: string | null, emoji: any) {
    const gid = role?.guild_id ?? role?.guildId ?? guildId;
    if (!gid || !role?.id) throw new Error("Couldn't determine the role");
    if (emoji.custom) {
        const icon = await emojiImageData(emoji.id);
        await RestAPI.patch({ url: `/guilds/${gid}/roles/${role.id}`, body: { icon, unicode_emoji: null } });
    } else {
        await RestAPI.patch({ url: `/guilds/${gid}/roles/${role.id}`, body: { icon: null, unicode_emoji: emoji } });
    }
}

function Picker({ role, guildId, onClose }: any) {
    const [tab, setTab] = React.useState("unicode");
    const [busy, setBusy] = React.useState(false);
    const custom = React.useMemo(() => getGuildEmojis(guildId), [guildId]);
    const data = tab === "unicode" ? UNICODE : custom;
    const choose = async (item: any) => {
        if (busy) return;
        setBusy(true);
        try { await setRoleIcon(role, guildId, item); showToast("Role icon updated"); onClose(); }
        catch (e: any) { showToast(e?.message || "Failed to update role icon"); setBusy(false); }
    };
    return <RN.View style={{ backgroundColor: "#111214", borderRadius: 16, padding: 16, maxHeight: "80%" }}>
        <RN.Text style={{ color: "white", fontSize: 20, fontWeight: "700", marginBottom: 12 }}>Choose role icon</RN.Text>
        <RN.View style={{ flexDirection: "row", marginBottom: 10 }}>
            <RN.TouchableOpacity onPress={() => setTab("unicode")} style={{ flex: 1, padding: 10, backgroundColor: tab === "unicode" ? "#5865F2" : "#2B2D31", borderRadius: 8, marginRight: 5 }}><RN.Text style={{ color: "white", textAlign: "center" }}>Emoji</RN.Text></RN.TouchableOpacity>
            <RN.TouchableOpacity onPress={() => setTab("custom")} style={{ flex: 1, padding: 10, backgroundColor: tab === "custom" ? "#5865F2" : "#2B2D31", borderRadius: 8, marginLeft: 5 }}><RN.Text style={{ color: "white", textAlign: "center" }}>Server emoji</RN.Text></RN.TouchableOpacity>
        </RN.View>
        <RN.FlatList data={data} numColumns={7} keyExtractor={(x: any, i: number) => x.custom ? x.id : `${x}-${i}`} renderItem={({ item }: any) => <RN.TouchableOpacity disabled={busy} onPress={() => choose(item)} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            {item.custom ? <RN.Image source={{ uri: `https://cdn.discordapp.com/emojis/${item.id}.png?size=64` }} style={{ width: 30, height: 30 }} /> : <RN.Text style={{ fontSize: 27 }}>{item}</RN.Text>}
        </RN.TouchableOpacity>} />
        <RN.TouchableOpacity onPress={onClose} style={{ marginTop: 10, padding: 12 }}><RN.Text style={{ color: "#B5BAC1", textAlign: "center" }}>Cancel</RN.Text></RN.TouchableOpacity>
    </RN.View>;
}

function closeAlert() {
    try { (metro.findByProps("openLazy", "close") as any)?.close?.(); } catch {}
}

function openPicker(role: any, guildId: string | null) {
    if (!role?.id) { showToast("Couldn't find the role"); return; }
    showCustomAlert(Picker, { role, guildId, onClose: closeAlert });
}

function sourceMatches(fn: any, key: string): boolean {
    if (typeof fn !== "function") return false;
    let s = "";
    try { s = Function.prototype.toString.call(fn); } catch {}
    if (/role\s*icon|you can edit this on desktop|unicode_emoji|ROLE_ICONS|roleIcon|role_icon/i.test(s)) return true;
    return /role/i.test(key) && /setting|display|edit/i.test(key);
}

function patchExport(mod: any, key: string) {
    if (!mod || patched.has(mod)) return;
    if (!sourceMatches(mod[key], key)) return;
    try {
        const un = patcher.after("MobileRoleIcon", mod, key, (args: any[], res: any) => {
            try {
                const role = findRole(args);
                const guildId = role?.guild_id ?? role?.guildId ?? findGuildId(args);
                return transformTree(res, role, guildId);
            } catch { return res; }
        });
        if (typeof un === "function") { unpatches.push(un); patched.add(mod); }
    } catch {}
}

export default {
    onLoad: () => {
        try {
            const modules = metro.findAll((m: any) => {
                try {
                    if (!m || typeof m !== "object") return false;
                    return Object.keys(m).some(k => sourceMatches(m[k], k));
                } catch { return false; }
            });
            for (const mod of modules) for (const key of Object.keys(mod)) patchExport(mod, key);
        } catch {}
    },
    onUnload: () => { while (unpatches.length) { try { unpatches.pop()?.(); } catch {} } },
};
