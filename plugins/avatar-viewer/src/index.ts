import { findByName, findByProps } from "@vendetta/metro";
import { before } from "@vendetta/patcher";
import { ReactNative as RN } from "@vendetta/metro/common";
import { showToast } from "@vendetta/ui/toasts";

let unpatch: (() => void) | undefined;

const openAvatar = (user: any, guildId?: string, pressed?: any) => {
    try {
        const size = findByProps("AVATAR_MAX_SIZE")?.AVATAR_MAX_SIZE ?? 1024;
        const url = user.getAvatarURL(guildId, size, true);
        // Default avatars can be a bundled image (a number) instead of a link
        if (typeof url !== "string") return showToast("This is a default avatar");

        // Zoom out from the tapped avatar when its position can be measured
        const { width, height } = RN.Dimensions.get("window");
        const origin = pressed?.measureInWindow
            ? pressed
            : { x: 0, y: (height - width) / 2, width, height: width, resizeMode: "contain" };

        findByProps("openMediaModal").openMediaModal({
            initialSources: [{ uri: url, sourceURI: url, mediaIndex: 0, width: size, height: size, accessoryType: "embed" }],
            initialIndex: 0,
            originViewOrOriginLayout: origin,
            analyticsSource: "user_profile_avatar",
            openAs: "action-sheet",
            shareable: false,
            disableDownload: false,
            disableMediaOverlayButton: true,
            disableMediaOverlayFooter: true,
        });
    } catch (e: any) {
        showToast("Avatar Viewer: " + String(e?.message ?? e));
    }
};

export default {
    onLoad: () => {
        const mod = findByName("UserProfileAvatar", false);
        if (!mod?.default) return showToast("Avatar Viewer: profile avatar not found");

        unpatch = before("default", mod, ([props]: any[]) => {
            // Leave avatars that already do something when tapped
            if (!props?.user || props.onPress) return;
            return [{ ...props, onPress: (e: any) => openAvatar(props.user, props.guildId, e?.currentTarget) }];
        });
    },
    onUnload: () => unpatch?.(),
};
