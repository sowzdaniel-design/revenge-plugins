import { findByName } from "@vendetta/metro";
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

const SwitchButton = () =>
    React.createElement(
        RN.TouchableOpacity,
        {
            onPress: openAccounts,
            accessibilityRole: "button",
            style: {
                marginTop: 8,
                paddingVertical: 10,
                borderRadius: 20,
                alignItems: "center",
                backgroundColor: "#5865F2",
            },
        },
        React.createElement(RN.Text, { style: { color: "#FFFFFF", fontWeight: "600" } }, "Switch Account"),
    );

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
