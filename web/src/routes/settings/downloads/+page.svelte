<script lang="ts">
    import { browser } from "$app/environment";
    import { onMount } from "svelte";
    import { t } from "$lib/i18n/translations";

    import SettingsCategory from "$components/settings/SettingsCategory.svelte";

    import IconFolderOpen from "@tabler/icons-svelte/IconFolderOpen.svelte";
    import IconX from "@tabler/icons-svelte/IconX.svelte";

    const api = browser ? window.cobaltDesktop : undefined;
    const isDesktop = !!api?.chooseSavePath;

    let savePath: string | null = null;
    let loaded = false;
    let busy = false;

    onMount(async () => {
        if (api?.getSavePath) {
            try {
                savePath = await api.getSavePath();
            } catch {}
        }
        loaded = true;
    });

    const choose = async () => {
        if (!api?.chooseSavePath || busy) return;
        busy = true;
        try {
            savePath = await api.chooseSavePath();
        } catch {}
        busy = false;
    };

    const clear = async () => {
        if (!api?.clearSavePath || busy) return;
        busy = true;
        try {
            savePath = await api.clearSavePath();
        } catch {}
        busy = false;
    };
</script>

<svelte:head>
    <title>{$t("settings.page.downloads")} ~ {$t("general.cobalt")}</title>
</svelte:head>

<SettingsCategory
    sectionId="downloads-save-path"
    title={$t("settings.downloads.title")}
>
    {#if !loaded}
        <span class="subtext">{$t("settings.downloads.loading")}</span>
    {:else if !isDesktop}
        <span class="subtext">{$t("settings.downloads.desktop_only")}</span>
    {:else}
        <div class="save-path-card" class:unset={!savePath}>
            <div class="save-path-info">
                <div class="save-path-label">{$t("settings.downloads.current")}</div>
                <div class="save-path-value" title={savePath || undefined}>
                    {savePath || $t("settings.downloads.ask")}
                </div>
                <div class="save-path-description">
                    {$t("settings.downloads.description")}
                </div>
            </div>
            <div class="save-path-actions">
                <button
                    class="button save-path-button"
                    on:click={choose}
                    disabled={busy}
                >
                    <IconFolderOpen />
                    {$t("settings.downloads.choose")}
                </button>
                {#if savePath}
                    <button
                        class="button save-path-button"
                        on:click={clear}
                        disabled={busy}
                    >
                        <IconX />
                        {$t("settings.downloads.clear")}
                    </button>
                {/if}
            </div>
        </div>
    {/if}
</SettingsCategory>

<style>
    .save-path-card {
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

    .save-path-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        flex: 1 1 220px;
    }

    .save-path-label {
        font-size: 13px;
        font-weight: 600;
        color: var(--secondary);
    }

    .save-path-value {
        font-size: 13px;
        font-weight: 500;
        color: var(--secondary);
        overflow-wrap: anywhere;
        line-height: 1.4;
    }

    .save-path-card.unset .save-path-value {
        color: var(--gray);
        font-weight: 500;
    }

    .save-path-description {
        font-size: 12px;
        line-height: 1.4;
        color: var(--gray);
    }

    .save-path-actions {
        display: flex;
        flex-direction: row;
        gap: 8px;
        flex-wrap: wrap;
    }

    .save-path-button {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 13px;
        padding: 8px 12px;
    }

    .save-path-button :global(svg) {
        width: 17px;
        height: 17px;
    }
</style>
