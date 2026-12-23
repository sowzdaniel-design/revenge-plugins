import { findByProps } from "@vendetta/metro";
import { after, instead } from "@vendetta/patcher";
import { showToast } from "@vendetta/ui/toasts";

let patches: (() => void)[] = [];

export default {
    onLoad: () => {
        // Discord's experiment that keeps profile frames switched off
        const experiment = findByProps("useIsProfileFramesEnabled")?.default;
        if (!experiment?.useConfig) return showToast("Profile Frames: feature flag not found");

        const enable = (_: any, config: any) => ({ ...config, enableProfileFrames: true });
        patches.push(after("useConfig", experiment, enable));
        if (experiment.getConfig) patches.push(after("getConfig", experiment, enable));

        // Shows frames in the Shop. Purchase rules are left as Discord sets them
        const shop = findByProps("useCanViewProfileFramesInCollectiblesShop");
        if (shop) patches.push(instead("useCanViewProfileFramesInCollectiblesShop", shop, () => true));
        else showToast("Profile Frames: shop check not found");
    },
    onUnload: () => {
        patches.forEach((unpatch) => unpatch());
        patches = [];
    },
};
