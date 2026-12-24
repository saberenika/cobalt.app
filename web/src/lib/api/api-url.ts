import env from "$lib/env";
import { get } from "svelte/store";
import settings from "$lib/state/settings";

declare global {
    interface Window {
        COBALT_API_URL?: string;
    }
}

export const currentApiURL = () => {
    const processingSettings = get(settings).processing;
    const customInstanceURL = processingSettings.customInstanceURL;

    if (processingSettings.enableCustomInstances && customInstanceURL.length > 0) {
        return new URL(customInstanceURL).origin;
    }

    // desktop builds inject the address of their bundled local api instance
    if (typeof window !== "undefined" && window.COBALT_API_URL) {
        try {
            return new URL(window.COBALT_API_URL).origin;
        } catch {}
    }

    return new URL(env.DEFAULT_API!).origin;
}
