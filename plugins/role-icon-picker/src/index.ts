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

// The mobile Save button never sends the icon, so save it as soon as it's picked
const setIcon = async (guildId: string, roleId: string, emoji: any) => {
    try {
        const icon = emoji.id ? await emojiToDataUri(emoji.id) : null;
        const unicodeEmoji = emoji.id ? null : (emoji.optionallyDiverseSequence ?? emoji.surrogates);
        if (!icon && !unicodeEmoji) return showToast("Couldn't read that emoji");

        await findByProps("updateRole", "deleteRole").updateRole(guildId, roleId, { icon, unicodeEmoji });
        showToast("Role icon saved");
    } catch (e: any) {
        showToast("Role icon not saved: " + String(e?.body?.message ?? e?.message ?? e));
    }
};

const openPicker = (guildId: string, roleId: string) => {
    findByProps("openEmojiPickerActionSheet").openEmojiPickerActionSheet({
        guildId,
        pickerIntention: CHAT_PICKER,
        onPressEmoji: (emoji: any) => {
            findByProps("openLazy", "hideActionSheet").hideActionSheet();
            if (emoji) setIcon(guildId, roleId, emoji);
        },
    });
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

            // Only the icon is tappable, shown at full brightness
            row.props.subLabel = "Tap the icon to change it";
            row.props.disabled = false;
            row.props.onPress = undefined;
            row.props.trailing = React.createElement(
                RN.TouchableOpacity,
                {
                    onPress: () => openPicker(guild.id, role.id),
                    hitSlop: { top: 12, bottom: 12, left: 12, right: 12 },
                    accessibilityRole: "button",
                    accessibilityLabel: "Change role icon",
                    style: { paddingTop: 2 },
                },
                row.props.trailing?.props?.children,
            );
        });
    },
    onUnload: () => unpatch?.(),
};
