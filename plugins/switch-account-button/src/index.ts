import { findByName, findByProps } from "@vendetta/metro";
import { after } from "@vendetta/patcher";
import { React, ReactNative as RN } from "@vendetta/metro/common";
import { findInReactTree } from "@vendetta/utils";
import { showToast } from "@vendetta/ui/toasts";

let unpatch: (() => void) | undefined;

// Only opens Discord's own account manager; no account data is touched here
const openAccounts = () => {
    const open = findByName("openManageAccountsModal");
    if (!open) return showToast("Account manager not found");
    open();
};

// Same button and icon style as Edit Profile
const SwitchButton = () => {
    const { Button } = findByProps("Button", "ActionSheetCloseButton");
    const { ArrowsUpDownIcon } = findByProps("ArrowsUpDownIcon");

    return React.createElement(
        RN.View,
        // Pulls the button up to close the large gap under Edit Profile
        { style: { marginTop: -16 } },
        React.createElement(Button, {
            variant: "primary",
            icon: React.createElement(ArrowsUpDownIcon, { size: "sm", color: "#FFFFFF" }),
            text: "Switch Account",
            onPress: openAccounts,
            grow: true,
        }),
    );
};

const isButtonRow = (node: any) => !!node?.props?.navigateToProfileCustomization;

export default {
    onLoad: () => {
        const mod = findByName("YouScreenUserProfileContent", false);
        if (!mod?.default) return showToast("Switch Account: You screen not found");

        unpatch = after("default", mod, (_: any, tree: any) => {
            const parent = findInReactTree(tree, (n: any) => Array.isArray(n?.props?.children) && n.props.children.some(isButtonRow));
            if (!parent) return;

            const children = [...parent.props.children];
            const index = children.findIndex(isButtonRow);
            children.splice(index + 1, 0, React.createElement(SwitchButton, { key: "switch-account" }));
            parent.props.children = children;
        });
    },
    onUnload: () => unpatch?.(),
};
