// SPDX-License-Identifier: GPL-3.0-only
// Adapted from Stealmoji (Fierdetta, Fiery, pylix, aliernfrog). See CREDITS.md.
import { find, findByProps, findByStoreName } from "@vendetta/metro";
import { constants, React } from "@vendetta/metro/common";
import { getAssetIDByName } from "@vendetta/ui/assets";
import { ErrorBoundary, Forms } from "@vendetta/ui/components";
import { showToast } from "@vendetta/ui/toasts";
import { stickerUrl } from "./StickerButtons";

const { FormDivider, FormIcon, FormRow } = Forms;
const sheets = () => findByProps("openLazy", "hideActionSheet");

const upload = (sticker: any, guild: any, name: string) =>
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

// Discord's own alert box and text field
function askName(sticker: any, guild: any) {
    sheets().hideActionSheet();
    const { openAlert, AlertModal, AlertActionButton, TextInput } = findByProps("openAlert", "AlertModal", "TextInput");
    let name: string = sticker.name;

    openAlert(
        "sticker-saver-name",
        <AlertModal
            title="Sticker name"
            extraContent={<TextInput isClearable defaultValue={name} placeholder="Sticker name" onChange={(value: string) => (name = value)} />}
            actions={
                <>
                    <AlertActionButton text={`Add to ${guild.name}`} variant="primary" onPress={() => upload(sticker, guild, name.trim())} />
                    <AlertActionButton text="Cancel" variant="secondary" />
                </>
            }
        />,
    );
}

// Sticker slots by boost level, plus any extra ones the server has
const isFull = (guild: any) => {
    const stickers = findByStoreName("StickersStore")?.getStickersByGuildId(guild.id);
    if (!stickers) return false; // Not loaded: let Discord check on upload
    const base = guild.features?.has("MORE_STICKERS") ? 60 : [5, 15, 30, 60][guild.premiumTier ?? 0];
    return stickers.length >= base + (guild.premiumFeatures?.additionalStickerSlots ?? 0);
};

function ServerList({ sticker }: any) {
    const { BottomSheetTitleHeader, ActionSheetCloseButton } = findByProps("BottomSheetTitleHeader", "ActionSheetCloseButton");
    const { BottomSheetFlatList } = findByProps("BottomSheetScrollView");
    const { default: GuildIcon, GuildIconSizes } = findByProps("GuildIconSizes");
    const PermissionStore = findByStoreName("PermissionStore");

    const guilds = Object.values(findByStoreName("GuildStore").getGuilds()).filter((guild: any) =>
        PermissionStore.can(constants.Permissions.MANAGE_GUILD_EXPRESSIONS, guild));

    return (
        <>
            <BottomSheetTitleHeader
                title={`Stealing ${sticker.name}`}
                leading={<FormIcon style={{ marginRight: 12, opacity: 1 }} source={{ uri: stickerUrl(sticker) }} disableColor />}
                trailing={<ActionSheetCloseButton onPress={() => sheets().hideActionSheet()} />}
            />
            <BottomSheetFlatList
                style={{ flex: 1 }}
                contentContainerStyle={{ paddingBottom: 24 }}
                data={guilds}
                renderItem={({ item }: any) => {
                    const full = isFull(item);
                    return <FormRow
                        disabled={full}
                        subLabel={full ? "No slots available" : undefined}
                        leading={<GuildIcon guild={item} size={GuildIconSizes.MEDIUM} animate={false} />}
                        label={item.name}
                        trailing={<FormIcon style={{ opacity: 1 }} source={getAssetIDByName("ic_add_24px")} />}
                        onPress={full ? undefined : () => askName(sticker, item)}
                    />;
                }}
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
