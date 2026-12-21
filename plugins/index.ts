import { findByStoreName } from "@vendetta/metro";
import { FluxDispatcher } from "@vendetta/metro/common";
import { after } from "@vendetta/patcher";
import { storage } from "@vendetta/plugin";

const UserStore = findByStoreName("UserStore");
const GuildStore = findByStoreName("GuildStore");
const ChannelStore = findByStoreName("ChannelStore");
const SelectedChannelStore = findByStoreName("SelectedChannelStore");

let unpatch: (() => void) | undefined;

// Saved on your phone as: account id -> server id -> channel id
const savedForMe = (): Record<string, string> | undefined => {
    const me = UserStore.getCurrentUser()?.id;
    if (!me) return;
    storage.channels ??= {};
    storage.channels[me] ??= {};
    return storage.channels[me];
};

const remember = (guildId?: string, channelId?: string) => {
    // Skips DMs and pages that aren't real channels
    if (!guildId || !channelId || ChannelStore.getChannel(channelId)?.guild_id !== guildId) return;
    const saved = savedForMe();
    if (saved) saved[guildId] = channelId;
};

const onSelect = (e: any) => remember(e.guildId, e.channelId);

export default {
    onLoad: () => {
        // Start with whatever the app remembers right now
        Object.keys(GuildStore.getGuilds()).forEach((id) =>
            remember(id, SelectedChannelStore.getCurrentlySelectedChannelId(id)),
        );

        FluxDispatcher.subscribe("CHANNEL_SELECT", onSelect);

        unpatch = after("getChannelId", SelectedChannelStore, ([guildId, useDefault]: any[]) => {
            // Only step in when the app has forgotten this server's channel
            if (!guildId || useDefault === false || SelectedChannelStore.getCurrentlySelectedChannelId(guildId)) return;

            const channelId = savedForMe()?.[guildId];
            if (channelId && ChannelStore.getChannel(channelId)) return channelId;
        });
    },
    onUnload: () => {
        FluxDispatcher.unsubscribe("CHANNEL_SELECT", onSelect);
        unpatch?.();
    },
};
