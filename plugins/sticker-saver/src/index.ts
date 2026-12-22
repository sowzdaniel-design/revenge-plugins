import { findByProps, findByStoreName } from "@vendetta/metro";
import { React, ReactNative as RN } from "@vendetta/metro/common";
import { after, before } from "@vendetta/patcher";
import { showConfirmationAlert } from "@vendetta/ui/alerts";
import { showToast } from "@vendetta/ui/toasts";

let unpatch: (() => void) | undefined;

// Records how far we get, and only shows it if the buttons never appear
let steps: string[] = [];
const step = (text: string) => { if (!steps.includes(text)) steps.push(text); };

const GUILD_STICKER = 2; // Server stickers, not Discord's official ones
const LOTTIE = 3; // A format servers can't normally upload

// Servers where you're allowed to add stickers
const myServers = () => {
    const { Permissions } = findByProps("Permissions");
    const PermissionStore = findByStoreName("PermissionStore");
    return Object.values(findByStoreName("GuildStore").getGuilds())
        .filter((guild: any) =>
            PermissionStore.can(Permissions.CREATE_GUILD_EXPRESSIONS, guild) ||
            PermissionStore.can(Permissions.MANAGE_GUILD_EXPRESSIONS, guild))
        .sort((a: any, b: any) => a.name.localeCompare(b.name));
};

const stickerUrl = (sticker: any) => sticker.format_type === 4
    ? `https://media.discordapp.net/stickers/${sticker.id}.gif`
    : `https://cdn.discordapp.com/stickers/${sticker.id}.png`;

const saveSticker = async (sticker: any) => {
    try {
        showToast("Saving sticker...");
        // The same save function Discord uses for images in chat (0 = image)
        await findByProps("downloadMediaAsset").downloadMediaAsset(stickerUrl(sticker), 0);
    } catch (e: any) {
        showToast("Couldn't save sticker: " + String(e?.message ?? e));
    }
};

const addSticker = async (sticker: any, guild: any) => {
    const gif = sticker.format_type === 4;
    const uri = stickerUrl(sticker);

    try {
        showToast("Adding sticker...");
        await findByProps("createGuildSticker").createGuildSticker({
            platform: "mobile",
            guildId: guild.id,
            name: sticker.name,
            tags: sticker.tags || sticker.name,
            description: sticker.description ?? "",
            uri,
            mimeType: gif ? "image/gif" : "image/png",
        });
        showToast(`Added to ${guild.name}`);
    } catch (e: any) {
        showToast("Couldn't add sticker: " + String(e?.body?.message ?? e?.message ?? e));
    }
};

const SaveSticker = ({ renderableSticker }: any) => {
    const { useStickerForRenderableSticker } = findByProps("useStickerForRenderableSticker");
    const [sticker] = useStickerForRenderableSticker(renderableSticker, true);
    const [choosing, setChoosing] = React.useState(false);
    step(`4. buttons drawn: sticker type ${sticker?.type}, format ${sticker?.format_type}`);

    if (sticker?.type !== GUILD_STICKER || sticker.format_type === LOTTIE) return null;

    const { Button } = findByProps("Button", "ActionSheetCloseButton");

    return React.createElement(
        RN.View,
        { style: { paddingHorizontal: 16, paddingBottom: 16, gap: 8 } },
        React.createElement(Button, {
            variant: "primary",
            text: choosing ? "Cancel" : "Add to Server",
            onPress: () => setChoosing(!choosing),
            grow: true,
        }),
        React.createElement(Button, {
            variant: "secondary",
            text: "Save to Device",
            onPress: () => saveSticker(sticker),
            grow: true,
        }),
        choosing && React.createElement(
            RN.ScrollView,
            { style: { maxHeight: 250 }, nestedScrollEnabled: true, contentContainerStyle: { gap: 8 } },
            myServers().length
                ? myServers().map((guild: any) =>
                    React.createElement(Button, {
                        key: guild.id,
                        variant: "secondary",
                        text: guild.name,
                        onPress: () => {
                            setChoosing(false);
                            addSticker(sticker, guild);
                        },
                        grow: true,
                    }))
                : React.createElement(RN.Text, { style: { color: "#949BA4", textAlign: "center" } },
                    "You can't add stickers to any of your servers"),
        ),
    );
};

// Adds our buttons to the loaded pop-up
const addButtons = (sheet: any) => {
    // The pop-up is usually wrapped (memoised): then the real component is in "type"
    const wrapped = typeof sheet.default !== "function";
    return after(wrapped ? "type" : "default", wrapped ? sheet.default : sheet, ([props]: any[], tree: any) => {
    // The pop-up holds one content box, so the buttons go inside it
    const content = tree?.props?.children;
    step(`3. pop-up drawn, content box: ${!!content?.props}`);
    if (!content?.props) return showToast("Sticker Saver: couldn't add the buttons");

    content.props.children = [
        content.props.children,
        React.createElement(SaveSticker, { key: "save-sticker", renderableSticker: props.renderableSticker }),
    ];
});
};

let unpatchSheet: (() => void) | undefined;

export default {
    onLoad: () => {
        // Discord only loads the sticker pop-up when it's first opened, so wait for that
        const LazyActionSheet = findByProps("openLazy", "hideActionSheet");
        let active = true;

        const unpatchOpen = before("openLazy", LazyActionSheet, ([loading, name]: any[]) => {
            if (!/sticker/i.test(String(name))) return;
            steps = [`1. opened: ${name}`];
            setTimeout(() => !steps.some((t) => t.startsWith("4.")) && showConfirmationAlert({
                title: "Sticker Saver test",
                content: steps.join("\n"),
                confirmText: "OK",
                onConfirm: () => {},
            }), 2500);
            if (name !== "sticker_detail_action_sheet") return;
            loading.then((sheet: any) => {
                step(`2. code loaded: ${typeof sheet?.default}`);
                if (active && !unpatchSheet) unpatchSheet = addButtons(sheet);
            });
        });

        unpatch = () => {
            active = false;
            unpatchOpen();
            unpatchSheet?.();
            unpatchSheet = undefined;
        };
    },
    onUnload: () => unpatch?.(),
};
