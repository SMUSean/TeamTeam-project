/**
 * @file assetCache.js
 * @author Ashesh Pahari, Lee Jonah
 */
import deer from "../assets/deer.jpg";
import fern from "../assets/fern.png";
import lake from "../assets/lake.jpg";
import heron from "../assets/heron.jpg";
import coyote from "../assets/coyote.jpg";
import shroud from "../assets/shroud.jpg";
import pinebox from "../assets/pinebox.jpg";
import burialOption from "../assets/burialOption.jpg";
import firstpic from "../assets/firstpic.jpg";

const GALLERY_CACHE_KEY = "woodland_gallery_images_v2";
const decodedUrls = new Set();

const STATIC_ASSETS = [
  lake,
  heron,
  deer,
  coyote,
  fern,
  shroud,
  pinebox,
  burialOption,
  firstpic,
  "/deer_in_forests.jpg",
  "/colorful_flowers.jpg",
  "/cute_mushroom_in_forests.jpg",
  "/fern-leaves.jpg",
  "/ferns.jpg",
  "/red-maple.jpg",
];

// Support both legacy image URLs and the new metadata format.
function normalizeGalleryImages(images) {
  return images
    .map((image) => {
      if (typeof image === "string") {
        return {
          imageUrl: image,
          username: null,
        };
      }

      if (image && typeof image.imageUrl === "string") {
        return {
          imageUrl: image.imageUrl,
          username: typeof image.username === "string" ? image.username : null,
        };
      }

      return null;
    })
    .filter(Boolean);
}

export function preloadAndDecodeImage(src) {
  if (!src || decodedUrls.has(src)) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    const img = new Image();

    const done = () => {
      decodedUrls.add(src);
      resolve();
    };

    if (img.decode) {
      img.src = src;
      img.decode().then(done).catch(done);
    } else {
      img.onload = done;
      img.onerror = done;
      img.src = src;
    }
  });
}

export function getCachedGalleryImages() {
  try {
    const raw = sessionStorage.getItem(GALLERY_CACHE_KEY);
    const images = raw ? JSON.parse(raw) : null;

    return Array.isArray(images) ? normalizeGalleryImages(images) : null;
  } catch {
    return null;
  }
}

export async function fetchAndCacheGalleryImages() {
  const cached = getCachedGalleryImages();

  // Preload cached images for immediate display.
  if (cached) {
    cached.forEach((image) => preloadAndDecodeImage(image.imageUrl));
  }

  try {
    // Always request the current approved image list.
    const res = await fetch("/api/gallery/approved", {
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Gallery request failed: ${res.status}`);
    }

    const json = await res.json();

    if (!Array.isArray(json.images)) {
      throw new Error("Invalid gallery response.");
    }

    const images = normalizeGalleryImages(json.images);

    try {
      sessionStorage.setItem(GALLERY_CACHE_KEY, JSON.stringify(images));
    } catch {
      // Ignore storage quota errors.
    }

    // Preload images without delaying the updated gallery list.
    images.forEach((image) => preloadAndDecodeImage(image.imageUrl));

    return images;
  } catch (error) {
    console.error("Failed to refresh gallery images:", error);

    // Retain cached images if the backend is unavailable.
    if (cached) {
      return cached;
    }

    throw error;
  }
}

export function warmAppCache() {
  STATIC_ASSETS.forEach(preloadAndDecodeImage);
  fetchAndCacheGalleryImages().catch(() => {});
}
