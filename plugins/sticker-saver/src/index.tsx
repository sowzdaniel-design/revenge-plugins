// SPDX-License-Identifier: GPL-3.0-only
// Adapted from Stealmoji (Fierdetta, Fiery, pylix, aliernfrog). See CREDITS.md.
import { findByProps } from "@vendetta/metro";
import { React } from "@vendetta/metro/common";
import { after, before } from "@vendetta/patcher";
import StickerButtons from "./ui/StickerButtons";

export default {
    onLoad() {
        const LazyActionSheet = findByProps("openLazy", "hideActionSheet");
        let active = true;
        let unpatchSheet: (() => void) | undefined;

        // The sticker pop-up's code only loads when it's first opened
        const unpatchOpen = before("openLazy", LazyActionSheet, ([loading, name]: any[]) => {
            if (name !== "sticker_detail_action_sheet") return;
            loading.then((sheet: any) => {
                if (!active || unpatchSheet) return;
                const wrapped = typeof sheet.default !== "function";
                unpatchSheet = after(wrapped ? "type" : "default", wrapped ? sheet.default : sheet, ([props]: any[], tree: any) => {
                    const content = tree?.props?.children;
                    if (!content?.props) return;
                    content.props.children = [
                        content.props.children,
                        <StickerButtons key="sticker-buttons" renderableSticker={props.renderableSticker} />,
                    ];
                });
            });
        });

        this.stop = () => {
            active = false;
            unpatchOpen();
            unpatchSheet?.();
        };
    },
    onUnload() {
        this.stop?.();
    },
    stop: undefined as undefined | (() => void),
};
