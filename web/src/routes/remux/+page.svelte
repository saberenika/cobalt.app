<script lang="ts">
    import { onMount } from "svelte";
    import { page } from "$app/stores";

    import { t } from "$lib/i18n/translations";
    import {
        createRemuxPipeline,
        createAudioExtractPipeline,
        audioExtractFormats,
        type AudioExtractFormat,
    } from "$lib/task-manager/queue";

    import DropReceiver from "$components/misc/DropReceiver.svelte";
    import FileReceiver from "$components/misc/FileReceiver.svelte";
    import BulletExplain from "$components/misc/BulletExplain.svelte";

    import IconRepeat from "@tabler/icons-svelte/IconRepeat.svelte";
    import IconMusic from "@tabler/icons-svelte/IconMusic.svelte";
    import IconDevices from "@tabler/icons-svelte/IconDevices.svelte";
    import IconInfoCircle from "@tabler/icons-svelte/IconInfoCircle.svelte";

    let draggedOver = false;
    let files: FileList | undefined;

    let mode: "remux" | "audio" = "remux";
    let audioFormat: AudioExtractFormat = "mp3";

    onMount(() => {
        if ($page.url.searchParams.get("mode") === "audio") {
            mode = "audio";
        }
    });

    $: acceptExtensions = mode === "audio"
        ? ["mp4", "webm", "mov", "mkv", "m4v", "mp3", "m4a", "wav", "ogg"]
        : ["mp4", "webm", "mp3", "ogg", "opus", "wav", "m4a"];

    const processFiles = async () => {
        if (!files) return;

        for (let i = 0; i < files?.length; i++) {
            const type = files[i].type;
            // TODO: stricter type limits?
            if (type.startsWith("video/") || type.startsWith("audio/")) {
                if (mode === "audio") {
                    createAudioExtractPipeline(files[i], audioFormat);
                } else {
                    createRemuxPipeline(files[i]);
                }
            }
        }

        files = undefined;
    };
</script>

<svelte:head>
    <title>{$t("tabs.remux")} ~ {$t("general.cobalt")}</title>
    <meta
        property="og:title"
        content="{$t('tabs.remux')} ~ {$t('general.cobalt')}"
    />
</svelte:head>

<DropReceiver bind:files bind:draggedOver onDrop={processFiles} id="remux-container">
    <div id="remux-open" tabindex="-1" data-first-focus>
        <div id="remux-receiver">
            <FileReceiver
                bind:draggedOver
                bind:files
                onImport={processFiles}
                acceptTypes={["video/*", "audio/*"]}
                acceptExtensions={acceptExtensions}
            />

            <div id="remux-controls">
                <div class="control-row">
                    <span class="control-label">{$t("remux.mode.label")}</span>
                    <div class="choice-row" role="group" aria-label={$t("remux.mode.label")}>
                        <button
                            type="button"
                            class="button"
                            class:active={mode === "remux"}
                            aria-pressed={mode === "remux"}
                            onclick={() => (mode = "remux")}
                        >
                            <IconRepeat class="choice-icon" />
                            {$t("remux.mode.remux")}
                        </button>
                        <button
                            type="button"
                            class="button"
                            class:active={mode === "audio"}
                            aria-pressed={mode === "audio"}
                            onclick={() => (mode = "audio")}
                        >
                            <IconMusic class="choice-icon" />
                            {$t("remux.mode.audio")}
                        </button>
                    </div>
                </div>

                {#if mode === "audio"}
                    <div class="control-row">
                        <span class="control-label">{$t("remux.format.label")}</span>
                        <div class="choice-row" role="group" aria-label={$t("remux.format.label")}>
                            {#each audioExtractFormats as format}
                                <button
                                    type="button"
                                    class="button format-button"
                                    class:active={audioFormat === format}
                                    aria-pressed={audioFormat === format}
                                    onclick={() => (audioFormat = format)}
                                >
                                    {format}
                                </button>
                            {/each}
                        </div>
                    </div>
                {/if}
            </div>
        </div>

        <div id="remux-bullets">
            <BulletExplain
                title={$t("remux.bullet.purpose.title")}
                description={$t("remux.bullet.purpose.description")}
                icon={IconRepeat}
            />

            <BulletExplain
                title={$t("remux.bullet.explainer.title")}
                description={$t("remux.bullet.explainer.description")}
                icon={IconInfoCircle}
            />

            <BulletExplain
                title={$t("remux.bullet.privacy.title")}
                description={$t("remux.bullet.privacy.description")}
                icon={IconDevices}
            />
        </div>
    </div>
</DropReceiver>

<style>
    :global(#remux-container) {
        display: flex;
        justify-content: center;
        align-items: center;
        width: 100%;
    }

    #remux-open {
        display: flex;
        flex-direction: row;
        justify-content: center;
        align-items: center;
        text-align: center;
        gap: 48px;
    }

    #remux-receiver {
        max-width: 450px;
        display: flex;
        flex-direction: column;
        gap: var(--padding);
    }

    #remux-controls {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
    }

    .control-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 8px;
    }

    .control-label {
        font-size: 12px;
        font-weight: 500;
        color: var(--gray);
    }

    .choice-row {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
    }

    .choice-row :global(.button) {
        padding: 6px 12px;
        font-size: 13px;
        gap: 5px;
    }

    .choice-row :global(.choice-icon) {
        width: 15px;
        height: 15px;
        stroke-width: 1.8px;
    }

    .choice-row :global(.format-button) {
        min-width: 44px;
        font-family: "IBM Plex Mono", monospace;
    }

    #remux-bullets {
        display: flex;
        flex-direction: column;
        gap: 18px;
        max-width: 450px;
    }

    @media screen and (max-width: 920px) {
        #remux-open {
            flex-direction: column;
            gap: var(--padding);
        }

        #remux-bullets {
            padding: var(--padding);
        }
    }

    @media screen and (max-width: 535px) {
        #remux-bullets {
            gap: var(--padding);
        }
    }

    @media screen and (max-height: 750px) and (max-width: 535px) {
        :global(#remux-container:not(.processing)) {
            justify-content: start;
            align-items: start;
            padding-top: var(--padding);
        }
    }
</style>
