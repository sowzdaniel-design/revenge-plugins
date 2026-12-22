// SPDX-License-Identifier: GPL-3.0-only
// Adapted from Stealmoji (Fierdetta, Fiery, pylix, aliernfrog). See CREDITS.md.
import { findByProps } from "@vendetta/metro";
import { clipboard, React, ReactNative as RN } from "@vendetta/metro/common";
import { getAssetIDByName } from "@vendetta/ui/assets";
import { Button } from "@vendetta/ui/components";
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

    return (
        <RN.View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
            {buttons.map(({ text, callback }) => (
                <Button
                    key={text}
                    color={Button.Colors.BRAND}
                    text={text}
                    size={Button.Sizes.SMALL}
                    onPress={callback}
                    style={{ marginTop: 12 }}
                />
            ))}
        </RN.View>
    );
}
