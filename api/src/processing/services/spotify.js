import { env, genericUserAgent } from "../../config.js";
import { resolveRedirectingURL } from "../url.js";

import youtube, { searchYouTube } from "./youtube.js";

const normalizeText = (text) => {
    return (text || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\((?:official|audio|video|lyrics?|hd|hq|4k)[^)]*\)/g, " ")
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/[^a-z0-9]+/g, " ")
        .trim();
};

const fetchEntity = async (type, id) => {
    const response = await fetch(`https://open.spotify.com/embed/${type}/${id}`, {
        headers: {
            "user-agent": genericUserAgent,
            "accept-language": "en",
        },
    }).catch(() => {});

    if (!response?.ok) return;

    const html = await response.text().catch(() => {});
    const raw = html?.match(
        /<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/
    )?.[1];

    if (!raw) return;

    try {
        return JSON.parse(raw)?.props?.pageProps?.state?.data?.entity;
    } catch {
        return;
    }
};

const scoreVideo = (video, { title, artist, durationSec }) => {
    const videoTitle = normalizeText(video.title);
    const videoAuthor = normalizeText(video.author);

    let score = 0;

    const titleTokens = title.split(" ").filter(t => t.length > 1);
    if (titleTokens.length) {
        const hits = titleTokens.filter(token => videoTitle.includes(token)).length;
        score += (hits / titleTokens.length) * 55;
    }

    if (artist) {
        const artistWords = artist.split(" ").filter(w => w.length > 1);
        if (videoAuthor.includes(artist) || videoTitle.includes(artist)) {
            score += 30;
        } else if (artistWords.some(word => videoAuthor.includes(word) || videoTitle.includes(word))) {
            score += 18;
        }
    }

    if (durationSec && video.duration) {
        const diff = Math.abs(video.duration - durationSec);
        if (diff <= 3) score += 25;
        else if (diff <= 10) score += 14;
        else if (diff <= 20) score -= 6;
        else score -= 22;
    }

    const text = `${videoTitle} ${videoAuthor}`;
    if (/(official audio|topic|audio|provided to youtube)/.test(text)) score += 8;
    if (/(live|cover|karaoke|reaction|remix|slowed|nightcore|sped up|8d audio)/.test(videoTitle)
        && !/(live|cover|karaoke|reaction|remix|slowed|nightcore|sped up|8d)/.test(title)) {
        score -= 18;
    }

    return score;
};

const pickBestVideo = (videos, meta) => {
    let best, bestScore = -Infinity;

    for (const video of videos) {
        if (!video?.id) continue;
        const score = scoreVideo(video, meta);
        if (score > bestScore) {
            bestScore = score;
            best = video;
        }
    }

    // don't return unrelated audio if nothing matched reasonably well
    if (bestScore < 20) return;
    return best;
};

export default async function (obj) {
    if (obj.shortLink) {
        const resolved = await resolveRedirectingURL(`https://spotify.link/${obj.shortLink}`);
        if (!resolved) {
            return { error: "fetch.short_link" };
        }
        obj = { ...obj, ...resolved };
    }

    if (obj.albumId || obj.playlistId) {
        return { error: "spotify.unsupported_link" };
    }

    if (!obj.trackId) {
        return { error: "link.unsupported" };
    }

    const entity = await fetchEntity("track", obj.trackId);
    if (!entity || entity.type !== "track") {
        return { error: "fetch.fail" };
    }

    if (entity.isPlayable === false) {
        return { error: "content.video.unavailable" };
    }

    const artists = (entity.artists || [])
        .map(artist => artist?.name?.trim())
        .filter(Boolean);

    const title = (entity.name || entity.title || "").trim();
    const artist = artists.join(", ");
    if (!title || !artist) {
        return { error: "fetch.empty" };
    }

    const durationSec = entity.duration ? Math.round(entity.duration / 1000) : undefined;
    if (durationSec && durationSec > env.durationLimit) {
        return { error: "content.too_long" };
    }

    const query = `${artist} ${title}`;
    const searchResults = await searchYouTube(query);
    const best = pickBestVideo(searchResults, {
        title: normalizeText(title),
        artist: normalizeText(artist),
        durationSec,
    });

    if (!best) {
        return { error: "fetch.empty" };
    }

    const verified = best.author?.toLowerCase().includes("- topic")
        || /official audio/i.test(best.title || "");

    const ytResult = await youtube({
        id: best.id,
        quality: "1080",
        codec: "h264",
        container: "auto",
        isAudioOnly: true,
        isAudioMuted: false,
        youtubeHLS: false,
    });

    if (!ytResult || ytResult.error) {
        return { error: "fetch.empty" };
    }

    const coverImages = entity.visualIdentity?.image || [];
    const cover = coverImages
        .slice()
        .sort((a, b) => (b.maxWidth || 0) - (a.maxWidth || 0))[0]?.url;

    const date = entity.releaseDate?.isoString?.slice(0, 10);

    // don't forward youtube's originalRequest: it would be replayed against
    // the spotify service on tunnel refresh.
    // streamService tells cobalt's stream layer to treat these urls like
    // youtube ones (chunked range requests + youtube headers), which avoids
    // googlevideo's ~30KB/s throttling of plain full downloads.
    const { originalRequest, ...rest } = ytResult;

    return {
        ...rest,
        streamService: "youtube",
        bestAudio: "m4a",
        cropCover: false,
        ...(cover ? { cover } : {}),
        filenameAttributes: {
            service: "spotify",
            id: obj.trackId,
            title,
            author: artist,
        },
        fileMetadata: {
            title,
            artist,
            ...(date ? { date } : {}),
        },
        matchedVideo: {
            id: best.id,
            title: best.title,
            author: best.author,
            verified,
        },
    };
}
