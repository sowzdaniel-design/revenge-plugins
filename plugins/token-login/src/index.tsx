import { findByName } from "@vendetta/metro";
import { React } from "@vendetta/metro/common";
import { after } from "@vendetta/patcher";
import { showToast } from "@vendetta/ui/toasts";
import TokenLoginButton from "./ui/TokenLoginButton";

let unpatch: (() => void) | undefined;

export default {
    onLoad: () => {
        const mod = findByName("Login", false);
        if (!mod?.default) return showToast("Token Login: login screen not found");

        unpatch = after("default", mod, (_: any, tree: any) => {
            if (!tree?.props) return;
            tree.props.children = [tree.props.children, <TokenLoginButton key="token-login" />];
        });
    },
    onUnload: () => unpatch?.(),
};
