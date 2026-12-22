import { findByName, findByProps, findByStoreName } from "@vendetta/metro";
import { React, ReactNative as RN } from "@vendetta/metro/common";
import { after } from "@vendetta/patcher";
import { showToast } from "@vendetta/ui/toasts";

let unpatch: (() => void) | undefined;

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

const addSticker = async (sticker: any, guild: any) => {
    const gif = sticker.format_type === 4;
    const uri = gif
        ? `https://media.discordapp.net/stickers/${sticker.id}.gif`
        : `https://cdn.discordapp.com/stickers/${sticker.id}.png`;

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

export default {
    onLoad: () => {
        const mod = findByName("StickerDetailActionSheet", false);
        if (!mod?.default) return showToast("Sticker Saver: sticker pop-up not found");

        unpatch = after("default", mod, ([props]: any[], tree: any) => {
            if (!tree?.props) return;
            tree.props.children = [
                tree.props.children,
                React.createElement(SaveSticker, { key: "save-sticker", renderableSticker: props.renderableSticker }),
            ];
        });
    },
    onUnload: () => unpatch?.(),
};
