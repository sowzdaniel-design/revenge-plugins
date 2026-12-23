import { findByProps, findByStoreName } from "@vendetta/metro";
import { after, instead } from "@vendetta/patcher";
import { React, ReactNative as RN } from "@vendetta/metro/common";
import { showToast } from "@vendetta/ui/toasts";

let patches: (() => void)[] = [];

// Read-only: counts what the server sent to the Shop. Type 3 is a profile frame
const checkShop = () => {
    const products = findByStoreName("CollectiblesCategoryStore")?.products;
    if (!products) return showToast("Shop data not found");

    const list: any[] = Array.from(products.values?.() ?? Object.values(products));
    const count = (type: number) =>
        list.filter((p) => (p?.type ?? p?.items?.[0]?.type) === type).length;

    RN.Alert.alert(
        "Shop data",
        `Products: ${list.length}\nDecorations: ${count(0)}\nEffects: ${count(1)}\nNameplates: ${count(2)}\nFrames: ${count(3)}`,
    );
};

const Settings = () => {
    const { Button } = findByProps("Button", "ActionSheetCloseButton");
    return React.createElement(
        RN.View,
        { style: { padding: 16 } },
        React.createElement(Button, { text: "Check Shop data", onPress: checkShop }),
    );
};

export default {
    settings: Settings,
    onLoad: () => {
        // Discord's experiment that keeps profile frames switched off
        const experiment = findByProps("useIsProfileFramesEnabled")?.default;
        if (!experiment?.useConfig) return showToast("Profile Frames: feature flag not found");

        const enable = (_: any, config: any) => ({ ...config, enableProfileFrames: true });
        patches.push(after("useConfig", experiment, enable));
        if (experiment.getConfig) patches.push(after("getConfig", experiment, enable));

        // Frame edit button and promos. This does not control what the Shop lists
        const shop = findByProps("useCanViewProfileFramesInCollectiblesShop");
        if (shop) patches.push(instead("useCanViewProfileFramesInCollectiblesShop", shop, () => true));
        else showToast("Profile Frames: shop check not found");
    },
    onUnload: () => {
        patches.forEach((unpatch) => unpatch());
        patches = [];
    },
};
