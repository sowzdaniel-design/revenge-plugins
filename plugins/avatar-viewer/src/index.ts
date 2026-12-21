import { findByName, findByProps } from "@vendetta/metro";
import { before } from "@vendetta/patcher";
import { ReactNative as RN } from "@vendetta/metro/common";
import { showToast } from "@vendetta/ui/toasts";

let unpatch: (() => void) | undefined;

const openAvatar = (user: any, guildId?: string) => {
    try {
        const url = user.getAvatarURL(guildId, 1024, true);
        // Default avatars can be a bundled image (a number) instead of a link
        if (typeof url !== "string") return showToast("This is a default avatar");

        const { width } = RN.Dimensions.get("window");
        findByProps("openMediaModal").openMediaModal({
            initialSources: [{ uri: url, sourceURI: url, width: 1024, height: 1024 }],
            initialIndex: 0,
            originViewOrOriginLayout: { x: 0, y: 0, width, height: width, resizeMode: "contain" },
            openAs: "action-sheet",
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
            return [{ ...props, onPress: () => openAvatar(props.user, props.guildId) }];
        });
    },
    onUnload: () => unpatch?.(),
};
