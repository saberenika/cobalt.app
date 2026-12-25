<script lang="ts">
    import { t } from "$lib/i18n/translations";
    import { openURL } from "$lib/download";
    import { getServerInfo } from "$lib/api/server-info";
    import cachedInfo from "$lib/state/server-info";

    import Skeleton from "$components/misc/Skeleton.svelte";

    import IconMovie from "@tabler/icons-svelte/IconMovie.svelte";
    import IconHeadphones from "@tabler/icons-svelte/IconHeadphones.svelte";
    import IconPlayerPlay from "@tabler/icons-svelte/IconPlayerPlay.svelte";
    import IconCircleCheck from "@tabler/icons-svelte/IconCircleCheck.svelte";
    import IconHeartHandshake from "@tabler/icons-svelte/IconHeartHandshake.svelte";
    import IconBrandGithub from "@tabler/icons-svelte/IconBrandGithub.svelte";

    type ServiceInfo = {
        label: string;
        description: string;
    };

    type ServiceGroup = {
        id: string;
        services: Record<string, ServiceInfo>;
    };

    const catalog: ServiceGroup[] = [
        {
            id: "video",
            services: {
                "youtube": { label: "youtube", description: "videos, shorts & music — up to 4k" },
                "tiktok": { label: "tiktok", description: "videos, photos & full audio" },
                "instagram": { label: "instagram", description: "reels, posts & stories" },
                "facebook": { label: "facebook", description: "videos & reels" },
                "twitter": { label: "twitter / x", description: "videos, gifs & photos" },
                "reddit": { label: "reddit", description: "videos, gifs & photos" },
                "vimeo": { label: "vimeo", description: "videos" },
                "twitch clips": { label: "twitch clips", description: "clips" },
                "dailymotion": { label: "dailymotion", description: "videos" },
                "streamable": { label: "streamable", description: "videos" },
                "snapchat": { label: "snapchat", description: "stories & spotlights" },
                "pinterest": { label: "pinterest", description: "video & photo pins" },
                "tumblr": { label: "tumblr", description: "video & photo posts" },
                "bilibili": { label: "bilibili", description: "videos" },
                "vk": { label: "vk", description: "videos & clips" },
                "rutube": { label: "rutube", description: "videos" },
                "ok": { label: "ok.ru", description: "videos" },
                "loom": { label: "loom", description: "screen recordings" },
                "bluesky": { label: "bluesky", description: "photos & videos in posts" },
                "newgrounds": { label: "newgrounds", description: "videos & audio" },
            },
        },
        {
            id: "audio",
            services: {
                "soundcloud": { label: "soundcloud", description: "tracks & playlists — mp3, ogg, wav, opus" },
                "spotify": { label: "spotify", description: "single tracks, matched to the same audio on youtube" },
                "bandlab": { label: "bandlab", description: "track, post & revision links — m4a, mp3, ogg, wav, opus" },
            },
        },
    ];

    let loaded = false;
    let failed = false;
    let enabled: string[] = [];

    const load = async () => {
        await getServerInfo();

        if ($cachedInfo?.info?.cobalt?.services) {
            enabled = $cachedInfo.info.cobalt.services.map(s => s.toLowerCase());
            loaded = true;
        } else {
            failed = true;
        }
    };

    load();

    $: groups = catalog.map(group => ({
        id: group.id,
        services: Object.entries(group.services).filter(([name]) => enabled.includes(name)),
    }));

    $: unknownServices = loaded
        ? enabled.filter(name => !catalog.some(group => name in group.services))
        : [];

    const features = [
        "feature.video",
        "feature.audio",
        "feature.mute",
        "feature.photos",
        "feature.metadata",
        "feature.local",
        "feature.remux",
    ];
</script>

<svelte:head>
    <title>{$t("tabs.supported")} ~ {$t("general.cobalt")}</title>
    <meta
        property="og:title"
        content="{$t('tabs.supported')} ~ {$t('general.cobalt')}"
    />
</svelte:head>

<div id="supported-page">
    <div id="supported-scroll" tabindex="-1" data-first-focus>
        <header id="supported-header">
            <h1>{$t("supported.title")}</h1>
            <p>{$t("supported.intro")}</p>
        </header>

        {#if !loaded && !failed}
            <div class="skeleton-row">
                {#each { length: 6 } as _}
                    <Skeleton class="elevated" width="100%" height="58px" />
                {/each}
            </div>
            <span class="subtext">{$t("supported.status.loading")}</span>
        {:else if failed}
            <span class="subtext">{$t("supported.status.empty")}</span>
        {:else}
            {#each groups as group}
                {#if group.services.length}
                    <section class="supported-section" id={`supported-${group.id}`}>
                        <div class="section-title">
                            {#if group.id === "audio"}
                                <IconHeadphones />
                            {:else}
                                <IconMovie />
                            {/if}
                            <h2>{$t(`supported.section.${group.id}`)}</h2>
                        </div>
                        <div class="service-grid">
                            {#each group.services as [name, info]}
                                <div class="service-card" class:spotify={name === "spotify"}>
                                    <div class="service-name">
                                        {info.label}
                                        {#if name === "spotify"}
                                            <span class="mini-badge">via youtube</span>
                                        {/if}
                                    </div>
                                    <div class="service-description">{info.description}</div>
                                </div>
                            {/each}
                        </div>
                    </section>
                {/if}
            {/each}

            {#if unknownServices.length}
                <section class="supported-section">
                    <div class="service-grid">
                        {#each unknownServices as name}
                            <div class="service-card">
                                <div class="service-name">{name}</div>
                                <div class="service-description">{$t("supported.status.disabled")}</div>
                            </div>
                        {/each}
                    </div>
                </section>
            {/if}

            <section class="supported-section" id="supported-features">
                <div class="section-title">
                    <IconPlayerPlay />
                    <h2>{$t("supported.section.features")}</h2>
                </div>
                <ul class="feature-list">
                    {#each features as feature}
                        <li>
                            <IconCircleCheck />
                            <span>{$t(`supported.${feature}`)}</span>
                        </li>
                    {/each}
                </ul>
            </section>

            <section class="supported-section" id="supported-notes">
                <h2>{$t("supported.section.notes")}</h2>
                <p class="note-text">{$t("supported.note.spotify")}</p>
                <p class="note-text">{$t("supported.note.instance")}</p>
                <p class="note-text">{$t("supported.note.limits")}</p>
            </section>

            <section class="supported-section" id="supported-credits">
                <div class="section-title">
                    <IconHeartHandshake />
                    <h2>{$t("supported.credits.thanks.title")}</h2>
                </div>
                <p class="note-text">{$t("supported.credits.thanks.body")}</p>

                <div class="credit-cards">
                    <div class="credit-card">
                        <div class="credit-role">{$t("supported.credits.desktop.prefix")}</div>
                        <button
                            class="credit-link"
                            on:click={() => openURL("https://github.com/saberenika", false)}
                        >
                            <IconBrandGithub />
                            <span>Samuel Aberenika</span>
                        </button>
                        <div class="credit-sub">github.com/saberenika</div>
                    </div>
                    <div class="credit-card">
                        <div class="credit-role">{$t("supported.credits.cobalt.prefix")}</div>
                        <button
                            class="credit-link"
                            on:click={() => openURL("https://github.com/imputnet/cobalt", false)}
                        >
                            <IconBrandGithub />
                            <span>imput</span>
                        </button>
                        <div class="credit-sub">{$t("supported.credits.cobalt.suffix")}</div>
                    </div>
                </div>
            </section>
        {/if}
    </div>
</div>

<style>
    #supported-page {
        display: flex;
        justify-content: center;
        width: 100%;
        height: max-content;
        min-height: 100%;
    }

    #supported-scroll {
        width: 100%;
        max-width: 760px;
        height: max-content;
        padding: calc(var(--padding) * 2);
        padding-bottom: calc(var(--padding) * 4);
        display: flex;
        flex-direction: column;
        gap: calc(var(--padding) * 1.5);
        outline: none;
    }

    #supported-header h1 {
        font-size: 26px;
        font-weight: 600;
        color: var(--secondary);
        margin: 0 0 6px;
    }

    #supported-header p {
        font-size: 13.5px;
        line-height: 1.5;
        color: var(--gray);
        margin: 0;
    }

    .supported-section {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 10px;
    }

    .section-title {
        display: flex;
        align-items: center;
        gap: 8px;
        color: var(--secondary);
    }

    .section-title :global(svg) {
        width: 18px;
        height: 18px;
        stroke-width: 2;
        color: var(--gray);
    }

    h2 {
        font-size: 15px;
        font-weight: 600;
        margin: 0;
        color: var(--secondary);
    }

    .service-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
        gap: 8px;
    }

    .skeleton-row {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
        gap: 8px;
    }

    .service-card {
        background: var(--button);
        border-radius: var(--border-radius);
        box-shadow: var(--button-box-shadow);
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 3px;
    }

    .service-name {
        font-size: 13.5px;
        font-weight: 600;
        color: var(--secondary);
        display: flex;
        align-items: center;
        gap: 6px;
    }

    .service-description {
        font-size: 12px;
        line-height: 1.4;
        color: var(--gray);
    }

    .mini-badge {
        font-size: 10px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.03em;
        padding: 2px 6px;
        border-radius: 6px;
        background: var(--button-elevated);
        color: var(--gray);
    }

    .feature-list {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }

    .feature-list li {
        display: flex;
        align-items: flex-start;
        gap: 8px;
        font-size: 13px;
        line-height: 1.45;
        color: var(--secondary);
    }

    .feature-list :global(svg) {
        flex-shrink: 0;
        width: 17px;
        height: 17px;
        margin-top: 1px;
        color: var(--green);
    }

    .note-text {
        font-size: 13px;
        line-height: 1.5;
        color: var(--gray);
        margin: 0;
    }

    .credit-cards {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
        gap: 8px;
    }

    .credit-card {
        background: var(--button);
        border-radius: var(--border-radius);
        box-shadow: var(--button-box-shadow);
        padding: 12px 14px;
        display: flex;
        flex-direction: column;
        gap: 6px;
    }

    .credit-role {
        font-size: 12px;
        color: var(--gray);
        line-height: 1.4;
    }

    .credit-link {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 14px;
        font-weight: 600;
        color: var(--secondary);
        background: var(--button-elevated);
        box-shadow: none;
        border-radius: 8px;
        padding: 7px 10px;
        cursor: pointer;
        width: fit-content;
    }

    .credit-link :global(svg) {
        width: 17px;
        height: 17px;
    }

    .credit-sub {
        font-size: 12px;
        line-height: 1.4;
        color: var(--gray);
    }

    @media screen and (max-width: 535px) {
        #supported-scroll {
            padding: var(--padding);
            padding-bottom: calc(var(--sidebar-height-mobile) + var(--padding) * 2);
        }
    }
</style>
