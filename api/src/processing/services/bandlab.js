import { genericUserAgent } from "../../config.js";

const apiHeaders = {
    "user-agent": genericUserAgent,
    "accept": "application/json",
    "referer": "https://www.bandlab.com/",
    "x-client-id": "BandLab-Web",
    "x-client-version": "10.1.124",
};

const getJSON = async (url) => {
    const res = await fetch(url, {
        headers: apiHeaders,
        signal: AbortSignal.timeout(15000),
    }).catch(() => {});

    if (!res?.ok) return;
    return res.json().catch(() => {});
};

const clean = (value) => (
    typeof value === "string" ? value.replace(/\s+/g, " ").trim() : ""
);

export default async function (obj) {
    let url;
    try {
        url = new URL(obj.url);
    } catch {
        return { error: "link.invalid" };
    }

    const segments = url.pathname.split("/").filter(Boolean);
    const type = segments.find(part => ["track", "post", "revision"].includes(part))
        || (segments[0] === "embed" ? "embed" : null);

    const id = obj.id;
    if (!id) return { error: "link.unsupported" };

    let revision = null;
    let post = null;
    let track = null;

    if (type === "revision") {
        revision = await getJSON(`https://www.bandlab.com/api/v1.3/revisions/${encodeURIComponent(id)}?edit=false`);
    } else {
        const sharedKey = url.searchParams.get("sharedKey");
        const query = sharedKey ? `?sharedKey=${encodeURIComponent(sharedKey)}` : "";

        post = await getJSON(`https://www.bandlab.com/api/v1.3/posts/${encodeURIComponent(id)}${query}`);
        if (!post) return { error: "fetch.empty" };

        const revisionId = post.revisionId || post.revision?.id;
        if (post.revision && typeof post.revision === "object") {
            revision = post.revision;
        }

        if (!revision && !revisionId) {
            if (post.type === "Track" && post.track) {
                track = post.track;
            } else if (post.type === "Video" && post.video?.url) {
                const title = clean(post.caption).slice(0, 72) || "bandlab video";
                const author = clean(post.creator?.name) || "bandlab";

                return {
                    urls: post.video.url,
                    ...(post.video?.picture?.url ? { cover: post.video.picture.url } : {}),
                    filenameAttributes: { service: "bandlab", id, title, author },
                    fileMetadata: { title, artist: author },
                };
            } else {
                return { error: "fetch.empty" };
            }
        } else if (!revision) {
            revision = await getJSON(`https://www.bandlab.com/api/v1.3/revisions/${encodeURIComponent(revisionId)}?edit=false`);
        }
    }

    let audioUrl, title, author, cover;

    if (revision) {
        audioUrl = revision.mixdown?.file;
        title = clean(revision.song?.name) || clean(post?.track?.name);
        author = clean(revision.creator?.name) || clean(post?.creator?.name);
        cover = revision.song?.picture?.url || revision.creator?.picture?.url;
    } else if (track) {
        audioUrl = track.sample?.audioUrl;
        title = clean(track.name);
        author = clean(post?.creator?.name);
        cover = track.picture?.url || post?.creator?.picture?.url;
    }

    if (typeof audioUrl !== "string" || !/^https?:\/\//i.test(audioUrl)) {
        return { error: "fetch.empty" };
    }

    title = title || "bandlab track";
    author = author || "bandlab";

    return {
        urls: audioUrl,
        ...(cover ? { cover } : {}),
        filenameAttributes: { service: "bandlab", id, title, author },
        fileMetadata: { title, artist: author },
    };
}
