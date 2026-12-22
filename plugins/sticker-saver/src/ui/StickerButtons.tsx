// SPDX-License-Identifier: GPL-3.0-only
// Adapted from Stealmoji (Fierdetta, Fiery, pylix, aliernfrog). See CREDITS.md.
import { findByProps } from "@vendetta/metro";
import { clipboard, React, ReactNative as RN } from "@vendetta/metro/common";
import { getAssetIDByName } from "@vendetta/ui/assets";
import { showToast } from "@vendetta/ui/toasts";
import { showAddToServerSheet } from "./AddToServerSheet";

export const stickerUrl = (sticker: any) => sticker.format_type === 4
    ? `https://media.discordapp.net/stickers/${sticker.id}.gif`
    : `https://cdn.discordapp.com/stickers/${sticker.id}.png`;

export default function StickerButtons({ renderableSticker }: any) {
    const { useStickerForRenderableSticker } = findByProps("useStickerForRenderableSticker");
    const [sticker] = useStickerForRenderableSticker(renderableSticker, true);

    // Server stickers only (type 2), and not the Lottie format (3)
    if (sticker?.type !== 2 || sticker.format_type === 3) return null;

    const close = () => findByProps("openLazy", "hideActionSheet").hideActionSheet();
    const where = RN.Platform.select({ android: "Downloads", default: "Camera Roll" });

    const buttons = [
        { text: "Add to Server", callback: () => showAddToServerSheet(sticker) },
        {
            text: "Copy URL to clipboard",
            callback: () => {
                clipboard.setString(stickerUrl(sticker));
                close();
                showToast(`Copied ${sticker.name}'s URL to clipboard`, getAssetIDByName("ic_copy_message_link"));
            },
        },
        {
            text: `Save image to ${where}`,
            callback: () => {
                findByProps("downloadMediaAsset").downloadMediaAsset(stickerUrl(sticker), sticker.format_type === 4 ? 1 : 0);
                close();
                showToast(`Saved ${sticker.name} to ${where}`, getAssetIDByName("toast_image_saved"));
            },
        },
    ];

    // Discord's current button: rounded and full width, like Stealmoji's
    const { Button } = findByProps("Button", "ActionSheetCloseButton");

    return (
        // No side padding: the pop-up already has its own
        <RN.View style={{ marginTop: 4 }}>
            {buttons.map(({ text, callback }) => (
                <RN.View key={text} style={{ marginTop: 12 }}>
                    <Button variant="primary" size="lg" text={text} onPress={callback} grow />
                </RN.View>
            ))}
        </RN.View>
    );
}
