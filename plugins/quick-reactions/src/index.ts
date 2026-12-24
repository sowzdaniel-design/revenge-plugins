import { findByProps } from "@vendetta/metro";
import { after, before } from "@vendetta/patcher";
import { storage } from "@vendetta/plugin";
import { React } from "@vendetta/metro/common";
import { useProxy } from "@vendetta/storage";
import { showToast } from "@vendetta/ui/toasts";

type Pick = { emojiId?: string; emojiName: string; animated?: boolean };

const SLOTS = [0, 1, 2, 3, 4];
const KEYS = SLOTS.map((i) => `QUICK_REACTION_${i + 1}`);
const RESET = "QUICK_REACTION_RESET";

storage.picks ??= {};
let patches: (() => void)[] = [];

const resolve = (pick?: Pick) =>
    pick ? findByProps("disambiguatedEmojiFromSettingsValue").disambiguatedEmojiFromSettingsValue(pick) : null;
const keyOf = (emoji: any) => emoji?.id ?? emoji?.name;

// What the long-press row will hold: your picks first, then frequently used ones
const fill = (row: any[]) => {
    const chosen = row.map((_, i) => resolve(storage.picks[i]));
    const used = new Set(chosen.filter(Boolean).map(keyOf));
    const rest = row.filter((e) => e && !used.has(keyOf(e)));
    return chosen.map((emoji) => emoji ?? rest.shift() ?? null);
};

// Drawn with the same component and size as the double tap row
const RowEmoji = ({ slot }: { slot: number }) => {
    useProxy(storage);
    const frequent: any[] = findByProps("useFrequentlyUsedReactionEmojis").useFrequentlyUsedReactionEmojis(null);
    const emoji = fill(SLOTS.map((i) => frequent[i] ?? null))[slot];
    if (!emoji) return null;

    const src = emoji.id
        ? findByProps("getEmojiURL").getEmojiURL({ id: emoji.id, size: 24, animated: !!emoji.animated })
        : emoji.url;

    // 6523 is modules/emojis/native/Emoji.tsx in Discord 333.12
    const Emoji = (window as any).__r(6523).default;
    return React.createElement(Emoji, {
        src,
        name: emoji.id ? "" : emoji.surrogates,
        fastImageStyle: { width: 24, height: 24 },
        textEmojiStyle: { fontSize: 20 },
        adjustsFontSizeToFit: true,
    });
};

const choose = (slot: number) => {
    const intention = findByProps("EmojiIntention")?.EmojiIntention?.DEFAULT_REACT_EMOJI;
    findByProps("openEmojiPickerActionSheet").openEmojiPickerActionSheet({
        pickerIntention: intention,
        startExpanded: true,
        onPressEmoji: (emoji: any) => {
            if (!emoji) return;
            storage.picks[slot] = { emojiId: emoji.id, emojiName: emoji.name, animated: emoji.animated };
            showToast(`Quick reaction ${slot + 1} set to :${emoji.name}:`);
        },
    });
};

const addRows = () => {
    const module = findByProps("SETTING_RENDERER_CONFIG");
    const { createPressable } = findByProps("createPressable");
    const rows: Record<string, any> = {};

    SLOTS.forEach((slot) => {
        rows[KEYS[slot]] = createPressable({
            useTitle: () => `Quick reaction ${slot + 1}`,
            useDescription: () => {
                useProxy(storage);
                const pick = storage.picks[slot];
                return pick ? `:${pick.emojiName}:` : "Automatic (frequently used)";
            },
            useTrailing: () => React.createElement(RowEmoji, { slot }),
            parent: "CHAT",
            onPress: () => choose(slot),
            withArrow: true,
        });
    });
    rows[RESET] = createPressable({
        useTitle: () => "Reset quick reactions",
        parent: "CHAT",
        onPress: () => {
            storage.picks = {};
            showToast("Quick reactions reset");
        },
    });

    // Revenge may already define this as a getter, so wrap it instead of assigning into it
    const previous = Object.getOwnPropertyDescriptor(module, "SETTING_RENDERER_CONFIG")!;
    let value = previous.value;
    Object.defineProperty(module, "SETTING_RENDERER_CONFIG", {
        configurable: true,
        enumerable: true,
        get: () => ({ ...(previous.get ? previous.get.call(module) : value), ...rows }),
        set: (next) => (previous.set ? previous.set.call(module, next) : (value = next)),
    });
    patches.push(() => Object.defineProperty(module, "SETTING_RENDERER_CONFIG", previous));
};

export default {
    onLoad: () => {
        addRows();

        // Adds a section to Settings > Chat, under the double tap options
        patches.push(
            before("createList", findByProps("createList"), ([list]) => {
                const sections = list?.sections;
                const index = sections?.findIndex((s: any) => s?.settings?.includes("DOUBLE_TAP_EMOJI"));
                if (index === undefined || index < 0) return;
                const next = [...sections];
                next.splice(index + 1, 0, { label: "Quick Reactions", settings: [...KEYS, RESET] });
                return [{ ...list, sections: next }];
            }),
        );

        // Puts your picks into the long-press reaction row
        patches.push(
            after("useEmojisForReactionRow", findByProps("useEmojisForReactionRow"), (_, result: any[]) => {
                if (!Array.isArray(result)) return result;
                return fill(result);
            }),
        );
    },
    onUnload: () => {
        patches.reverse().forEach((unpatch) => unpatch());
        patches = [];
    },
};
