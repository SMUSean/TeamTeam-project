
/**
 * @file AdminModeration.jsx
 * @description Admin page for moderating user-submitted images.
 * Allows administrators to review, approve and reject pending images.
 * @author Lee Jonah
 */

import { useState, useEffect, useRef } from "react";

// Send an authenticated request to the backend
async function adminFetch(url, options = {}) {
  const token = sessionStorage.getItem("token");

  if (!token) {
    throw new Error("Authentication required.");
  }

  const response = await fetch(url, {
    ...options,
    cache: "no-store",
    headers: {
      ...options.headers,
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    const result = await response.json().catch(() => ({}));

    throw new Error(
      result.error || `Request failed (${response.status}).`
    );
  }

  return response;
}

export default function AdminModeration() {
  const [pendingImages, setPendingImages] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imageToReject, setImageToReject] = useState(null);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [unavailableCount, setUnavailableCount] = useState(0);
  const [refreshVersion, setRefreshVersion] = useState(0);

  const processingRef = useRef(false);
  const objectUrlsRef = useRef(new Set());
  const mountedRef = useRef(false);

  // Track component lifetime and release image URLs on unmount
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;

      objectUrlsRef.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      objectUrlsRef.current.clear();
    };
  }, []);

  // Retrieve pending images and their protected previews
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function loadPendingImages() {
      setLoading(true);
      setError("");
      setPendingImages([]);
      setUnavailableCount(0);
      setSelectedImage(null);
      setImageToReject(null);

      objectUrlsRef.current.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      objectUrlsRef.current.clear();

      try {
        const response = await adminFetch(
          "/api/admin/images/pending",
          { signal: controller.signal }
        );

        const result = await response.json();

        const images = await Promise.all(
          result.images.map(async (image) => {
            try {
              const previewResponse = await adminFetch(
                image.imageUrl,
                { signal: controller.signal }
              );

              const blob = await previewResponse.blob();

              if (!active) return null;

              const objectUrl = URL.createObjectURL(blob);

              objectUrlsRef.current.add(objectUrl);

              return {
                ...image,
                imageUrl: objectUrl,
              };
            } catch {
              if (!active) return null;

              return {
                ...image,
                imageUrl: null,
              };
            }
          })
        );

        if (!active) return;

        setPendingImages(images.filter(Boolean));
        setUnavailableCount(result.unavailableCount || 0);
      } catch (err) {
        if (active) {
          setError(err.message);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadPendingImages();

    return () => {
      active = false;
      controller.abort();
    };
  }, [refreshVersion]);

  // Approve or reject an image through the backend
  async function handleModeration(id, action) {
    if (processingRef.current) return;

    processingRef.current = true;

    setProcessingId(id);
    setError("");
    setMessage("");

    try {
      const response = await adminFetch(
        `/api/admin/images/${id}/${action}`,
        { method: "POST" }
      );

      const result = await response.json();

      if (!mountedRef.current) return;

      const reviewedImage = pendingImages.find(
        (image) => image.id === id
      );

      if (reviewedImage?.imageUrl) {
        URL.revokeObjectURL(reviewedImage.imageUrl);

        objectUrlsRef.current.delete(
          reviewedImage.imageUrl
        );
      }

      setPendingImages((previous) =>
        previous.filter((image) => image.id !== id)
      );

      setSelectedImage(null);
      setImageToReject(null);

      setMessage(result.message);
    } catch (err) {
      if (mountedRef.current) {
        setError(err.message);
        setImageToReject(null);
      }
    } finally {
      processingRef.current = false;

      if (mountedRef.current) {
        setProcessingId(null);
      }
    }
  }

  function handleApprove(id) {
    handleModeration(id, "approve");
  }

  function handleReject(id) {
    handleModeration(id, "reject");
  }

  // Close dialogs when Escape is pressed
  useEffect(() => {
    function handleKeyDown(event) {
      if (
        event.key === "Escape" &&
        !processingRef.current
      ) {
        setSelectedImage(null);
        setImageToReject(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Automatically clear success messages
  useEffect(() => {
    if (!message) return;

    const timer = setTimeout(() => {
      setMessage("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [message]);

  return (
    <section className="max-w-6xl mx-auto px-6 py-12 text-light-text dark:text-dark-text">
      <h1 className="text-3xl font-bold mb-4">
        Image Moderation
      </h1>

      <p className="mb-6">
        Review images submitted by users before publishing
        them to the gallery.
      </p>

      {/* Success message */}
      {message && (
        <div
          role="status"
          className="mb-6 p-4 rounded-lg bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100"
        >
          {message}
        </div>
      )}

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100"
        >
          {error}
        </div>
      )}

      {/* Warning for images unavailable on this server */}
      {unavailableCount > 0 && (
        <div
          role="status"
          className="mb-6 p-4 rounded-lg bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100"
        >
          {unavailableCount} pending image(s) are unavailable
          on this server and cannot currently be reviewed.
        </div>
      )}

      {/* Pending image heading and refresh button */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <h2 className="text-xl font-semibold">
          Pending Images ({pendingImages.length})
        </h2>

        <button
          type="button"
          data-cy="refresh-pending-images"
          disabled={loading || processingId !== null}
          onClick={() =>
            setRefreshVersion((previous) => previous + 1)
          }
          className="border rounded-md px-4 py-2 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Refresh
        </button>
      </div>

      {/* Loading state */}
      {loading ? (
        <div
          role="status"
          className="border rounded-lg p-10 text-center bg-light-background dark:bg-dark-background"
        >
          Loading pending images...
        </div>
      ) : pendingImages.length === 0 ? (
        <div className="border rounded-lg p-10 text-center bg-light-background dark:bg-dark-background">
          <h3 className="text-lg font-semibold mb-2">
            {error
              ? "Unable to display pending images"
              : "No pending images"}
          </h3>

          <p>
            {error
              ? "Use the Refresh button to try again."
              : unavailableCount > 0
                ? "There are no pending images available for review on this server."
                : "All submitted images have been reviewed."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {pendingImages.map((image) => (
            <article
              key={image.id}
              data-cy="pending-image-card"
              className="border border-light-border dark:border-dark-border rounded-lg overflow-hidden shadow-md bg-light-background dark:bg-dark-background"
            >
              {/* Clickable image preview */}
              {image.imageUrl ? (
                <button
                  type="button"
                  onClick={() => setSelectedImage(image)}
                  disabled={processingId !== null}
                  aria-label={`Preview image submitted by ${image.username}`}
                  className="block w-full overflow-hidden cursor-pointer"
                >
                  <img
                    src={image.imageUrl}
                    alt={`Submission by ${image.username}`}
                    className="w-full h-56 object-cover hover:scale-105 transition-transform duration-300"
                  />
                </button>
              ) : (
                <div className="w-full h-56 flex items-center justify-center bg-black/10 dark:bg-white/10">
                  <p>Image preview unavailable</p>
                </div>
              )}

              <div className="p-4">
                <p className="text-xs opacity-70 mb-3">
                  {image.imageUrl
                    ? "Click image to enlarge"
                    : "Refresh to retry loading the image"}
                </p>

                <p className="font-semibold">
                  Uploaded by: {image.username}
                </p>

                <p className="text-sm mt-1 opacity-80">
                  Submitted:{" "}
                  {new Date(
                    image.uploadDate
                  ).toLocaleDateString()}
                </p>

                <div className="flex gap-3 mt-5">
                  <button
                    type="button"
                    data-cy="approve-image"
                    disabled={
                      processingId !== null || !image.imageUrl
                    }
                    onClick={() => handleApprove(image.id)}
                    className="flex-1 bg-green-700 hover:bg-green-800 text-white rounded-md px-4 py-2 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {processingId === image.id && !imageToReject
                      ? "Processing..."
                      : "Approve"}
                  </button>

                  <button
                    type="button"
                    data-cy="reject-image"
                    disabled={
                      processingId !== null || !image.imageUrl
                    }
                    onClick={() => setImageToReject(image)}
                    className="flex-1 bg-red-700 hover:bg-red-800 text-white rounded-md px-4 py-2 cursor-pointer transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Reject
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Full-size image preview */}
      {selectedImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onClick={() => setSelectedImage(null)}
          className="fixed inset-0 z-[10000] bg-black/85 flex items-center justify-center p-6"
        >
          <div
            className="relative max-w-5xl w-full"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              autoFocus
              aria-label="Close image preview"
              onClick={() => setSelectedImage(null)}
              className="absolute top-2 right-2 bg-black/70 text-white rounded-full w-10 h-10 text-2xl cursor-pointer"
            >
              &times;
            </button>

            <img
              src={selectedImage.imageUrl}
              alt={`Submission by ${selectedImage.username}`}
              className="max-h-[80vh] max-w-full mx-auto object-contain rounded-lg"
            />

            <p className="text-white text-center mt-4">
              Uploaded by: {selectedImage.username}
            </p>
          </div>
        </div>
      )}

      {/* Rejection confirmation */}
      {imageToReject && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reject-dialog-title"
          onClick={() => {
            if (!processingRef.current) {
              setImageToReject(null);
            }
          }}
          className="fixed inset-0 z-[10000] bg-black/70 flex items-center justify-center p-6"
        >
          <div
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-md rounded-lg p-6 shadow-xl bg-light-background dark:bg-dark-background"
          >
            <h2
              id="reject-dialog-title"
              className="text-xl font-bold mb-4"
            >
              Reject Image
            </h2>

            <p className="mb-6">
              Are you sure you want to reject the image
              submitted by {imageToReject.username}?
            </p>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                autoFocus
                data-cy="cancel-rejection"
                disabled={processingId !== null}
                onClick={() => setImageToReject(null)}
                className="border rounded-md px-4 py-2 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>

              <button
                type="button"
                data-cy="confirm-rejection"
                disabled={processingId !== null}
                onClick={() => handleReject(imageToReject.id)}
                className="bg-red-700 hover:bg-red-800 text-white rounded-md px-4 py-2 cursor-pointer disabled:opacity-50"
              >
                {processingId !== null
                  ? "Processing..."
                  : "Confirm Rejection"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
