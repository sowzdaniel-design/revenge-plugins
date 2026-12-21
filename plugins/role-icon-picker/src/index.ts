import { findByName, findByProps } from "@vendetta/metro";
import { after } from "@vendetta/patcher";
import { React, ReactNative as RN } from "@vendetta/metro/common";
import { findInReactTree } from "@vendetta/utils";
import { showToast } from "@vendetta/ui/toasts";

let unpatch: (() => void) | undefined;

const CHAT_PICKER = 3;

// Role icons are uploaded as small images, so turn the custom emoji into one
const emojiToDataUri = async (id: string): Promise<string> => {
    const res = await fetch(`https://cdn.discordapp.com/emojis/${id}.png?size=128`);
    if (!res.ok) throw new Error("Couldn't download emoji: " + res.status);
    const blob = await res.blob();

    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).replace(/^data:[^;]*;/, "data:image/png;"));
        reader.onerror = () => reject(new Error("Couldn't read emoji"));
        reader.readAsDataURL(blob);
    });
};

const setIcon = async (roleId: string, emoji: any) => {
    try {
        const roles = findByProps("updateRoleIcon", "saveRoleSettings");

        if (emoji.id) {
            roles.updateRoleIcon(roleId, await emojiToDataUri(emoji.id), null);
        } else {
            roles.updateRoleIcon(roleId, null, emoji.optionallyDiverseSequence ?? emoji.surrogates);
        }
        showToast("Now tap Save to apply the icon");
    } catch (e: any) {
        showToast("Role Icon Picker: " + String(e?.message ?? e));
    }
};

const openPicker = (guildId: string, roleId: string) => {
    findByProps("openEmojiPickerActionSheet").openEmojiPickerActionSheet({
        guildId,
        pickerIntention: CHAT_PICKER,
        onPressEmoji: (emoji: any) => {
            findByProps("openLazy", "hideActionSheet").hideActionSheet();
            if (emoji) setIcon(roleId, emoji);
        },
    });
};

// Shows the newly picked icon before it has been saved
const preview = (role: any) => {
    if (role.unicodeEmoji) return React.createElement(RN.Text, { style: { fontSize: 22 } }, role.unicodeEmoji);
    if (role.icon?.startsWith("data:"))
        return React.createElement(RN.Image, { source: { uri: role.icon }, style: { width: 24, height: 24 } });
};

export default {
    onLoad: () => {
        const mod = findByName("GuildSettingsRoleEditDisplay", false);
        if (!mod?.default) return showToast("Role Icon Picker: role screen not found");

        unpatch = after("default", mod, ([props]: any[], tree: any) => {
            const { guild, role, locked } = props;
            // Only where the server is allowed to have role icons
            if (locked || !findByProps("canGuildUseRoleIcons").canGuildUseRoleIcons(guild, role)) return;

            const { intl, t } = findByProps("intl", "t");
            const desktopText = intl.string(t.ZTpgyG); // "You can edit this on desktop"
            const row = findInReactTree(tree, (n: any) => n?.props?.subLabel === desktopText);
            if (!row) return;

            row.props.subLabel = "Tap to choose an emoji";
            row.props.disabled = false;
            row.props.onPress = () => openPicker(guild.id, role.id);
            row.props.trailing = preview(role) ?? row.props.trailing;
        });
    },
    onUnload: () => unpatch?.(),
};
