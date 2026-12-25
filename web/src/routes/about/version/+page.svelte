<script lang="ts">
    import { browser } from "$app/environment";
    import { onMount } from "svelte";

    import { t } from "$lib/i18n/translations";
    import SectionHeading from "$components/misc/SectionHeading.svelte";

    import IconRefresh from "@tabler/icons-svelte/IconRefresh.svelte";
    import IconCloudDownload from "@tabler/icons-svelte/IconCloudDownload.svelte";
    import IconCheck from "@tabler/icons-svelte/IconCheck.svelte";

    type AppInfo = {
        version: string;
        platform: string;
        arch: string;
    };

    type UpdateResult = {
        ok: boolean;
        current?: string;
        latest?: string;
        hasUpdate?: boolean;
        name?: string;
        url?: string;
        downloadUrl?: string;
        publishedAt?: string | null;
        error?: string;
    };

    const api = browser ? window.cobaltDesktop : undefined;

    let appInfo = $state<AppInfo | null>(null);
    let result = $state<UpdateResult | null>(null);
    let checking = $state(false);
    let loaded = $state(false);

    const runCheck = async () => {
        if (!api?.checkForUpdates || checking) return;
        checking = true;
        try {
            result = await api.checkForUpdates();
        } catch {
            result = { ok: false, error: "couldn't reach github" };
        }
        checking = false;
    };

    onMount(async () => {
        if (api?.getAppVersion) {
            try {
                appInfo = await api.getAppVersion();
            } catch {}
        }
        loaded = true;
        if (api?.checkForUpdates) {
            runCheck();
        }
    });

    const openLink = (url?: string) => {
        if (url && api?.openExternal) api.openExternal(url);
    };

    const platformName = (platform?: string) => {
        if (platform === "darwin") return "macOS";
        if (platform === "win32") return "Windows";
        if (platform === "linux") return "Linux";
        return platform || "";
    };
</script>

<svelte:head>
    <title>{$t("about.page.version")} ~ {$t("general.cobalt")}</title>
</svelte:head>

<section class="version-page">
    <SectionHeading title={$t("about.title.version")} sectionId="app-version" />

    {#if !loaded}
        <span class="subtext">{$t("about.version.loading")}</span>
    {:else if !api?.getAppVersion}
        <span class="subtext">{$t("about.version.web")}</span>
    {:else}
        <div class="version-card">
            <div class="version-info">
                <div class="label">{$t("about.version.current")}</div>
                <div class="version-number">v{appInfo?.version}</div>
                <div class="sub">
                    {platformName(appInfo?.platform)}{#if appInfo?.arch} · {appInfo.arch}{/if}
                </div>
            </div>

            <button
                class="button check-button"
                onclick={runCheck}
                disabled={checking || !api?.checkForUpdates}
            >
                <span class:spin={checking} class="icon-wrap"><IconRefresh /></span>
                {#if checking}
                    {$t("about.version.checking")}
                {:else}
                    {$t("about.version.check")}
                {/if}
            </button>
        </div>

        {#if result}
            {#if !result.ok}
                <div class="status-card error">
                    <div class="status-body">
                        <div class="status-title">{$t("about.version.error")}</div>
                        {#if result.error}
                            <div class="status-sub">{result.error}</div>
                        {/if}
                    </div>
                    <button class="button small-button" onclick={runCheck} disabled={checking}>
                        {$t("about.version.retry")}
                    </button>
                </div>
            {:else if result.hasUpdate}
                <div class="status-card available">
                    <div class="status-icon"><IconCloudDownload /></div>
                    <div class="status-body">
                        <div class="status-title">
                            {$t("about.version.available", { value: result.latest || "" })}
                        </div>
                        <div class="status-sub">
                            v{appInfo?.version} → v{result.latest}
                        </div>
                        <div class="status-actions">
                            <button class="button primary-button" onclick={() => openLink(result?.downloadUrl || result?.url)}>
                                <IconCloudDownload />
                                {$t("about.version.download")}
                            </button>
                            <button class="button small-button" onclick={() => openLink(result?.url)}>
                                {$t("about.version.release")}
                            </button>
                        </div>
                    </div>
                </div>
            {:else}
                <div class="status-card ok">
                    <div class="status-icon"><IconCheck /></div>
                    <div class="status-body">
                        <div class="status-title">{$t("about.version.latest")}</div>
                        {#if result.latest}
                            <div class="status-sub">v{result.latest}</div>
                        {/if}
                    </div>
                </div>
            {/if}
        {/if}
    {/if}
</section>

<style>
    .version-page {
        display: flex;
        flex-direction: column;
        gap: 16px;
        width: 100%;
    }

    .subtext {
        font-size: 14px;
        color: var(--gray);
    }

    .version-card {
        display: flex;
        flex-direction: row;
        align-items: center;
        justify-content: space-between;
        gap: var(--padding);
        flex-wrap: wrap;
        background: var(--button);
        border-radius: var(--border-radius);
        box-shadow: var(--button-box-shadow);
        padding: var(--padding);
    }

    .version-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }

    .label {
        font-size: 12px;
        font-weight: 600;
        color: var(--secondary);
        opacity: 0.75;
    }

    .version-number {
        font-size: 26px;
        font-weight: 700;
        line-height: 1.15;
        color: var(--secondary);
    }

    .sub {
        font-size: 12px;
        color: var(--gray);
    }

    .button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        padding: 9px 13px;
        border-radius: var(--border-radius);
    }

    .button :global(svg) {
        width: 17px;
        height: 17px;
    }

    .icon-wrap {
        display: inline-flex;
        align-items: center;
        justify-content: center;
    }

    .check-button {
        color: var(--button-text);
    }

    .check-button:disabled {
        opacity: 0.6;
        cursor: default;
    }

    .spin {
        animation: version-spin 1s linear infinite;
    }

    @keyframes version-spin {
        to {
            transform: rotate(360deg);
        }
    }

    .status-card {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 10px;
        background: var(--button);
        border-radius: var(--border-radius);
        box-shadow: var(--button-box-shadow);
        padding: var(--padding);
    }

    .status-card.error {
        align-items: flex-start;
        justify-content: space-between;
        flex-wrap: wrap;
    }

    .status-icon {
        display: flex;
        align-items: center;
        justify-content: center;
        width: 34px;
        height: 34px;
        flex: 0 0 34px;
        border-radius: 50%;
        background: var(--button-elevated);
        color: var(--secondary);
    }

    .status-icon :global(svg) {
        width: 20px;
        height: 20px;
    }

    .status-card.ok .status-icon {
        color: var(--green);
    }

    .status-card.available .status-icon {
        color: var(--orange);
    }

    .status-body {
        display: flex;
        flex-direction: column;
        gap: 3px;
        min-width: 0;
        flex: 1 1 200px;
    }

    .status-title {
        font-size: 13px;
        font-weight: 600;
        color: var(--secondary);
    }

    .status-sub {
        font-size: 12px;
        color: var(--gray);
        overflow-wrap: anywhere;
    }

    .status-actions {
        display: flex;
        flex-direction: row;
        flex-wrap: wrap;
        gap: 8px;
        margin-top: 6px;
    }

    .primary-button {
        background: var(--secondary);
        color: var(--primary);
        box-shadow: none;
    }

    .primary-button:hover {
        background: var(--secondary);
        opacity: 0.85;
    }

    .small-button {
        font-size: 12px;
        padding: 7px 11px;
    }
</style>
