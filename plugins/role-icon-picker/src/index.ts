import { findByName, findByProps } from "@vendetta/metro";
import { after } from "@vendetta/patcher";
import { React, ReactNative as RN } from "@vendetta/metro/common";
import { findInReactTree } from "@vendetta/utils";
import { getAssetIDByName } from "@vendetta/ui/assets";
import { showToast } from "@vendetta/ui/toasts";

let unpatches: (() => void)[] = [];
// The open role screens, so an icon pick can turn on their Save button
const screens = new Map<string, any>();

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

// Remember the choice on the screen and show Save. Nothing is sent yet.
const choose = (roleId: string, pendingIcon: any) => {
    const screen = screens.get(roleId);
    if (!screen) return showToast("Role Icon Picker: reopen this role and try again");

    screen.pendingIcon = pendingIcon;
    screen.setState({ changed: true });
};

const pick = async (roleId: string, emoji: any) => {
    try {
        const icon = emoji.id ? await emojiToDataUri(emoji.id) : null;
        const unicodeEmoji = emoji.id ? null : (emoji.optionallyDiverseSequence ?? emoji.surrogates);
        if (!icon && !unicodeEmoji) return showToast("Couldn't read that emoji");

        choose(roleId, { icon, unicodeEmoji });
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
            if (emoji) pick(roleId, emoji);
        },
    });
};

// Makes Save send the icon first, then everything Discord normally saves
const hookSave = (screen: any) => {
    if (screen.iconSaveHooked) return;
    screen.iconSaveHooked = true;
    const original = screen.handleSaveRole;

    screen.handleSaveRole = async (...args: any[]) => {
        const pending = screen.pendingIcon;
        if (pending) {
            try {
                const { guild, role } = screen.props;
                await findByProps("updateRole", "deleteRole").updateRole(guild.id, role.id, pending);
                screen.pendingIcon = null;
            } catch (e: any) {
                return showToast("Role icon not saved: " + String(e?.body?.message ?? e?.message ?? e));
            }
        }
        return original(...args);
    };
};

const button = (label: string, onPress: () => void, child: any) =>
    React.createElement(
        RN.TouchableOpacity,
        { onPress, accessibilityRole: "button", accessibilityLabel: label, hitSlop: { top: 12, bottom: 12, left: 8, right: 8 } },
        child,
    );

const iconControls = (guildId: string, role: any, current: any) => {
    const pending = screens.get(role.id)?.pendingIcon;
    const shown = pending ?? role;
    const hasIcon = !!(shown.icon || shown.unicodeEmoji);

    let picture = current;
    if (pending?.unicodeEmoji) picture = React.createElement(RN.Text, { style: { fontSize: 22 } }, pending.unicodeEmoji);
    else if (pending?.icon) picture = React.createElement(RN.Image, { source: { uri: pending.icon }, style: { width: 24, height: 24 } });
    else if (pending) {
        // Discord's own placeholder for a role with no icon
        const { Icon, IconSizes } = findByProps("Icon", "IconSizes");
        picture = React.createElement(Icon, { source: getAssetIDByName("ic_icon_upload"), size: IconSizes.MEDIUM });
    }

    const { TrashIcon } = findByProps("TrashIcon");

    return React.createElement(
        RN.View,
        { style: { flexDirection: "row", alignItems: "center", gap: 20 } },
        hasIcon && button("Remove role icon", () => choose(role.id, { icon: null, unicodeEmoji: null }),
            React.createElement(TrashIcon, { size: "md", color: "#F23F43" })),
        button("Change role icon", () => openPicker(guildId, role.id), picture),
    );
};

export default {
    onLoad: () => {
        const edit = findByName("ConnectedGuildSettingsRoleEdit", false);
        const display = findByName("GuildSettingsRoleEditDisplay", false);
        if (!edit?.default || !display?.default) return showToast("Role Icon Picker: role screen not found");

        let renderHooked = false;
        unpatches.push(after("default", edit, (_: any, tree: any) => {
            const element = findInReactTree(tree, (n: any) => n?.type?.prototype?.renderSubScreenButtons);
            if (!element || renderHooked) return;
            renderHooked = true;

            unpatches.push(after("render", element.type.prototype, function (this: any) {
                screens.set(this.props.role.id, this);
                hookSave(this);
            }));
        }));

        unpatches.push(after("default", display, ([props]: any[], tree: any) => {
            const { guild, role, locked } = props;
            // Only where the server is allowed to have role icons
            if (locked || !findByProps("canGuildUseRoleIcons").canGuildUseRoleIcons(guild, role)) return;

            const { intl, t } = findByProps("intl", "t");
            const desktopText = intl.string(t.ZTpgyG); // "You can edit this on desktop"
            const row = findInReactTree(tree, (n: any) => n?.props?.subLabel === desktopText);
            if (!row) return;

            row.props.subLabel = "Tap the icon to change it";
            row.props.disabled = false;
            row.props.onPress = undefined;
            row.props.trailing = iconControls(guild.id, role, row.props.trailing?.props?.children);
        }));
    },
    onUnload: () => {
        unpatches.forEach((u) => u());
        unpatches = [];
        screens.clear();
    },
};
