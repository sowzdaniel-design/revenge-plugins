import { findByProps } from "@vendetta/metro";
import { NativeModules } from "@vendetta/metro/common";

import { React, ReactNative as RN } from "@vendetta/metro/common";
import { showToast } from "@vendetta/ui/toasts";

const login = (token: string) => {
    const t = token.trim();
    if (!t) return showToast("Enter a token first");

    // Reloading signs in fresh as whichever account this token belongs to.
    // Wrong or expired tokens just fail to connect, same as a bad password.
    findByProps("setToken", "getToken").setToken(t);
    // The same native reload Discord's own "Reload Discord" button uses
    NativeModules.BundleUpdaterManager.reload();
};

export default function TokenLoginButton() {
    const [token, setTokenValue] = React.useState("");
    const { Button, TextInput } = findByProps("Button", "TextInput");

    return (
        <RN.View style={{ paddingHorizontal: 16, paddingTop: 12, gap: 8 }}>
            <TextInput
                placeholder="Paste your token"
                value={token}
                onChange={setTokenValue}
                secureTextEntry
                isClearable
            />
            <Button variant="secondary" text="Login with Token" onPress={() => login(token)} grow />
        </RN.View>
    );
}
