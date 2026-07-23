const { readFile, writeFile } = require("node:fs/promises");
const path = require("node:path");

const API_BASE_URL = "https://www.googleapis.com/youtube/v3";
const SEED_VIDEO_ID = "uNbNQWTVsFc";
const THREE_STEP_MARKERS = ["学生意見発表風", "DJ風", "講演会風"];
const videosPath = path.resolve(__dirname, "..", "videos.json");

function parseChapters(description = "") {
  const chapters = [];
  const chapterPattern = /^\s*((?:\d{1,2}:)?\d{1,2}:\d{2})\s+(?:[-–—]\s*)?(.+?)\s*$/gm;

  for (const match of description.matchAll(chapterPattern)) {
    const parts = match[1].split(":").map(Number);
    const startSeconds = parts.reduce((total, part) => total * 60 + part, 0);
    chapters.push({
      timestamp: match[1],
      startSeconds,
      title: match[2],
    });
  }

  return chapters;
}

async function youtubeApi(resource, params, apiKey) {
  const url = new URL(`${API_BASE_URL}/${resource}`);
  for (const [name, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") url.searchParams.set(name, value);
  }
  url.searchParams.set("key", apiKey);

  const response = await fetch(url);
  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    const message = body.error?.message || `HTTP ${response.status}`;
    throw new Error(`YouTube Data API error: ${message}`);
  }

  return body;
}

async function getUploadsPlaylistId(apiKey) {
  const video = await youtubeApi("videos", {
    part: "snippet",
    id: SEED_VIDEO_ID,
  }, apiKey);
  const channelId = video.items?.[0]?.snippet?.channelId;

  if (!channelId) {
    throw new Error(`Channel not found for seed video ${SEED_VIDEO_ID}`);
  }

  const channel = await youtubeApi("channels", {
    part: "contentDetails",
    id: channelId,
  }, apiKey);
  const uploadsPlaylistId = channel.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;

  if (!uploadsPlaylistId) {
    throw new Error(`Uploads playlist not found for channel ${channelId}`);
  }

  return uploadsPlaylistId;
}

async function getAllUploads(playlistId, apiKey) {
  const uploads = [];
  let pageToken;

  do {
    const page = await youtubeApi("playlistItems", {
      part: "snippet,contentDetails",
      playlistId,
      maxResults: "50",
      pageToken,
    }, apiKey);

    for (const item of page.items || []) {
      const videoId = item.contentDetails?.videoId || item.snippet?.resourceId?.videoId;
      if (!videoId) continue;

      const { title, description, publishedAt, thumbnails } = item.snippet;
      uploads.push({ title, description, publishedAt, thumbnails, videoId });
    }

    pageToken = page.nextPageToken;
  } while (pageToken);

  return uploads;
}

function normalizeExistingVideo(video) {
  const videoId = video.videoId || video.id;
  if (!videoId) return null;

  const normalized = { ...video, videoId };
  delete normalized.id;
  delete normalized.url;
  delete normalized.thumbnail;
  return normalized;
}

async function main() {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) {
    throw new Error("YOUTUBE_API_KEY environment variable is not set.");
  }

  const uploadsPlaylistId = await getUploadsPlaylistId(apiKey);
  const uploads = await getAllUploads(uploadsPlaylistId, apiKey);
  const threeStepVideos = uploads
    .filter((video) => THREE_STEP_MARKERS.some((marker) => video.description.includes(marker)))
    .map((video) => ({ ...video, chapters: parseChapters(video.description) }));

  const existingVideos = JSON.parse(await readFile(videosPath, "utf8"));
  const videosById = new Map();

  for (const video of existingVideos) {
    const normalized = normalizeExistingVideo(video);
    if (normalized) videosById.set(normalized.videoId, normalized);
  }
  for (const video of threeStepVideos) {
    videosById.set(video.videoId, { ...videosById.get(video.videoId), ...video });
  }

  const videos = [...videosById.values()].sort(
    (a, b) => new Date(b.publishedAt || 0) - new Date(a.publishedAt || 0),
  );
  await writeFile(videosPath, `${JSON.stringify(videos, null, 2)}\n`, "utf8");

  console.log(`Scanned ${uploads.length} upload(s).`);
  console.log(`Saved ${videos.length} unique video(s), including ${threeStepVideos.length} 3step video(s).`);
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
