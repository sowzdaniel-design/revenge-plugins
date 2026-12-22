// SPDX-License-Identifier: GPL-3.0-only
// Adapted from Stealmoji (Fierdetta, Fiery, pylix, aliernfrog). See CREDITS.md.
import { find, findByProps, findByStoreName } from "@vendetta/metro";
import { constants, React } from "@vendetta/metro/common";
import { showInputAlert } from "@vendetta/ui/alerts";
import { getAssetIDByName } from "@vendetta/ui/assets";
import { ErrorBoundary, Forms } from "@vendetta/ui/components";
import { showToast } from "@vendetta/ui/toasts";
import { stickerUrl } from "./StickerButtons";

const { FormDivider, FormIcon, FormRow } = Forms;
const sheets = () => findByProps("openLazy", "hideActionSheet");

function askName(sticker: any, guild: any) {
    sheets().hideActionSheet();
    showInputAlert({
        title: "Sticker name",
        initialValue: sticker.name,
        placeholder: "Sticker name",
        confirmText: `Add to ${guild.name}`,
        confirmColor: undefined,
        cancelText: "Cancel",
        onConfirm: (name: string) => {
            findByProps("createGuildSticker").createGuildSticker({
                platform: "mobile",
                guildId: guild.id,
                name,
                tags: sticker.tags || name,
                description: sticker.description ?? "",
                uri: stickerUrl(sticker),
                mimeType: sticker.format_type === 4 ? "image/gif" : "image/png",
            })
                .then(() => showToast(`Added ${name} to ${guild.name}`, getAssetIDByName("Check")))
                .catch((e: any) => showToast(String(e?.body?.message ?? e?.message ?? e), getAssetIDByName("Small")));
        },
    });
}

function ServerList({ sticker }: any) {
    const ActionSheetTitleHeader = findByProps("ActionSheetTitleHeader").ActionSheetTitleHeader;
    const ActionSheetCloseButton = findByProps("ActionSheetTitleHeader").ActionSheetCloseButton;
    const { BottomSheetFlatList } = findByProps("BottomSheetScrollView");
    const { default: GuildIcon, GuildIconSizes } = findByProps("GuildIconSizes");
    const PermissionStore = findByStoreName("PermissionStore");

    const guilds = Object.values(findByStoreName("GuildStore").getGuilds()).filter((guild: any) =>
        PermissionStore.can(constants.Permissions.MANAGE_GUILD_EXPRESSIONS, guild));

    return (
        <>
            <ActionSheetTitleHeader
                title={`Stealing ${sticker.name}`}
                leading={<FormIcon style={{ marginRight: 12, opacity: 1 }} source={{ uri: stickerUrl(sticker) }} disableColor />}
                trailing={<ActionSheetCloseButton onPress={() => sheets().hideActionSheet()} />}
            />
            <BottomSheetFlatList
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingBottom: 24 }}
                data={guilds}
                renderItem={({ item }: any) => (
                    <FormRow
                        leading={<GuildIcon guild={item} size={GuildIconSizes.MEDIUM} animate={false} />}
                        label={item.name}
                        trailing={<FormIcon style={{ opacity: 1 }} source={getAssetIDByName("ic_add_24px")} />}
                        onPress={() => askName(sticker, item)}
                    />
                )}
                ItemSeparatorComponent={FormDivider}
                keyExtractor={(guild: any) => guild.id}
            />
        </>
    );
}

export function showAddToServerSheet(sticker: any) {
    const ActionSheet = findByProps("ActionSheet")?.ActionSheet ?? find((m: any) => m.render?.name === "ActionSheet");
    const element = (
        <ActionSheet scrollable>
            <ErrorBoundary>
                <ServerList sticker={sticker} />
            </ErrorBoundary>
        </ActionSheet>
    );
    sheets().openLazy(Promise.resolve({ default: () => element }), "StickerAddToServerSheet");
}
