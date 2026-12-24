import { findByProps } from "@vendetta/metro";
import { after, before } from "@vendetta/patcher";
import { storage } from "@vendetta/plugin";
import { ReactNative as RN, React } from "@vendetta/metro/common";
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

// The emoji shown beside the arrow, like the double tap row
const PickedEmoji = ({ slot }: { slot: number }) => {
    useProxy(storage);
    const emoji: any = resolve(storage.picks[slot]);
    if (!emoji) return null;

    const url = emoji.id
        ? findByProps("getEmojiURL").getEmojiURL({ id: emoji.id, size: 48, animated: !!emoji.animated })
        : emoji.url;
    if (!url) return React.createElement(RN.Text, { style: { fontSize: 20 } }, emoji.surrogates);

    return React.createElement(RN.Image, {
        source: typeof url === "number" ? url : { uri: url },
        style: { width: 24, height: 24 },
        resizeMode: "contain",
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
            useTrailing: () => React.createElement(PickedEmoji, { slot }),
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
                const chosen = result.map((_, i) => resolve(storage.picks[i]));
                const used = new Set(chosen.filter(Boolean).map(keyOf));
                const rest = result.filter((e) => e && !used.has(keyOf(e)));
                return chosen.map((emoji) => emoji ?? rest.shift() ?? null);
            }),
        );
    },
    onUnload: () => {
        patches.reverse().forEach((unpatch) => unpatch());
        patches = [];
    },
};
