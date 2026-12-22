import { findByProps } from "@vendetta/metro";
import { after } from "@vendetta/patcher";
import { showToast } from "@vendetta/ui/toasts";

let unpatch: (() => void) | undefined;

const ORBS = 4; // Discord's reward type number for virtual currency (orbs)

// Lower numbers are shown higher up
const rank = (quest: any) => {
    const status = quest.userStatus;
    if (status?.completedAt) return 0; // waiting to be claimed
    if (status?.enrolledAt) return 1; // accepted, still in progress
    const givesOrbs = quest.config?.rewardsConfig?.rewards?.some((r: any) => r.type === ORBS);
    return givesOrbs ? 2 : 3;
};

// A finished quest can stay claimable for a while after the quest itself ends
const hasEnded = (quest: any) => {
    const config = quest.config;
    const end = quest.userStatus?.completedAt
        ? (config?.rewardsConfig?.rewardsExpireAt ?? config?.expiresAt)
        : config?.expiresAt;
    return !!end && new Date(end).getTime() <= Date.now();
};

export default {
    onLoad: () => {
        const hooks = findByProps("useFilteredQuests");
        if (!hooks) return showToast("Quest Sorter: quest list not found");

        // Reuse the result for the same list, so the screen isn't redrawn for nothing
        const cache = new WeakMap<any[], any[]>();

        unpatch = after("useFilteredQuests", hooks, ([tab]: any[], result: any) => {
            // Leave other tabs alone
            if (!result?.quests || tab !== hooks.QuestTabs?.ALL) return;

            let quests = cache.get(result.quests);
            if (!quests) {
                quests = result.quests
                    .filter((quest: any) => !quest.userStatus?.claimedAt && !hasEnded(quest))
                    // Within each group, Discord's own order is kept
                    .sort((a: any, b: any) => rank(a) - rank(b)) as any[];
                cache.set(result.quests, quests);
            }
            return { ...result, quests };
        });
    },
    onUnload: () => unpatch?.(),
};
