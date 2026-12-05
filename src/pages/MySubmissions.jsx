/**
 * @file MySubmissions.jsx
 * @description Displays the authenticated user's image submissions
 * and their current moderation statuses.
 * @author Lee Jonah
 */

import { useState, useEffect } from "react";

const STATUS_STYLES = {
  pending:
    "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-100",
  approved: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100",
  rejected: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100",
  removed: "bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-100",
};

const STATUS_LABELS = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  removed: "Removed",
};

// Send an authenticated request to the backend.
async function submissionFetch(url, options = {}) {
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

    throw new Error(result.error || `Request failed (${response.status}).`);
  }

  return response;
}

export default function MySubmissions() {
  const [submissions, setSubmissions] = useState([]);
  const [selectedImage, setSelectedImage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);

  // Retrieve submissions and their protected image previews.
  useEffect(() => {
    const controller = new AbortController();
    const objectUrls = new Set();
    let active = true;

    async function loadSubmissions() {
      setLoading(true);
      setError("");
      setSubmissions([]);
      setSelectedImage(null);

      try {
        const response = await submissionFetch("/api/gallery/my-submissions", {
          signal: controller.signal,
        });

        const result = await response.json();

        const images = await Promise.all(
          result.submissions.map(async (submission) => {
            if (!submission.imageUrl) {
              return submission;
            }

            try {
              const previewResponse = await submissionFetch(
                submission.imageUrl,
                { signal: controller.signal },
              );

              const blob = await previewResponse.blob();

              if (!active) return null;

              const objectUrl = URL.createObjectURL(blob);
              objectUrls.add(objectUrl);

              return {
                ...submission,
                imageUrl: objectUrl,
              };
            } catch {
              if (!active) return null;

              return {
                ...submission,
                imageUrl: null,
              };
            }
          }),
        );

        if (active) {
          setSubmissions(images.filter(Boolean));
        }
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

    loadSubmissions();

    // Cancel requests and release private image previews.
    return () => {
      active = false;
      controller.abort();

      objectUrls.forEach((url) => {
        URL.revokeObjectURL(url);
      });

      objectUrls.clear();
    };
  }, [refreshVersion]);

  // Close the enlarged image when Escape is pressed.
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setSelectedImage(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Calculate submission counts from the retrieved records.
  const counts = {
    total: submissions.length,
    pending: 0,
    approved: 0,
    rejected: 0,
    removed: 0,
  };

  submissions.forEach((submission) => {
    if (Object.hasOwn(STATUS_LABELS, submission.status)) {
      counts[submission.status]++;
    }
  });

  const summaryItems = [
    { label: "Total", value: counts.total, key: "total" },
    { label: "Pending", value: counts.pending, key: "pending" },
    { label: "Approved", value: counts.approved, key: "approved" },
    { label: "Rejected", value: counts.rejected, key: "rejected" },
    { label: "Removed", value: counts.removed, key: "removed" },
  ];

  function unavailableMessage(status) {
    if (status === "rejected") {
      return "This submission was rejected.";
    }

    if (status === "removed") {
      return "This image was removed from the gallery.";
    }

    return "Image preview unavailable.";
  }

  return (
    <section className="max-w-6xl mx-auto px-6 py-12 text-light-text dark:text-dark-text">
      <h1 className="text-3xl font-bold mb-4">My Submissions</h1>

      <p className="mb-6">
        View your submitted images and track their approval status.
      </p>

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-lg bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100"
        >
          {error}
        </div>
      )}

      {/* Submission summary */}
      {!loading && !error && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
          {summaryItems.map((item) => (
            <div
              key={item.key}
              data-cy={`submission-count-${item.key}`}
              className="border border-light-border dark:border-dark-border rounded-lg p-4 text-center shadow-sm bg-light-background dark:bg-dark-background"
            >
              <p className="text-sm font-semibold mb-2">{item.label}</p>

              <p className="text-2xl font-bold">{item.value}</p>
            </div>
          ))}
        </div>
      )}

      {/* Submission history heading and refresh button */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <h2 className="text-xl font-semibold">Submission History</h2>

        <button
          type="button"
          data-cy="refresh-submissions"
          disabled={loading}
          onClick={() => setRefreshVersion((previous) => previous + 1)}
          className="border rounded-md px-4 py-2 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Refresh
        </button>
      </div>

      {/* Loading, error and empty states */}
      {loading ? (
        <div
          role="status"
          className="border rounded-lg p-10 text-center bg-light-background dark:bg-dark-background"
        >
          Loading your submissions...
        </div>
      ) : submissions.length === 0 ? (
        <div className="border rounded-lg p-10 text-center bg-light-background dark:bg-dark-background">
          <h3 className="text-lg font-semibold mb-2">
            {error ? "Unable to display submissions" : "No submissions yet"}
          </h3>

          <p>
            {error
              ? "Use the Refresh button to try again."
              : "Images you upload to the gallery will appear here."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {submissions.map((submission) => (
            <article
              key={submission.id}
              data-cy="submission-card"
              data-submission-id={submission.id}
              className="border border-light-border dark:border-dark-border rounded-lg overflow-hidden shadow-md bg-light-background dark:bg-dark-background"
            >
              {/* Image preview */}
              {submission.imageUrl ? (
                <button
                  type="button"
                  data-cy="submission-preview"
                  onClick={() => setSelectedImage(submission)}
                  aria-label={`Preview submission ${submission.id}`}
                  className="block w-full overflow-hidden cursor-pointer"
                >
                  <img
                    src={submission.imageUrl}
                    alt={`Submission ${submission.id}`}
                    className="w-full h-56 object-cover hover:scale-105 transition-transform duration-300"
                  />
                </button>
              ) : (
                <div
                  data-cy="submission-unavailable"
                  className="w-full h-56 flex items-center justify-center bg-black/10 dark:bg-white/10 p-6 text-center"
                >
                  <p>{unavailableMessage(submission.status)}</p>
                </div>
              )}

              {/* Submission details */}
              <div className="p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <p className="font-semibold">Submission #{submission.id}</p>

                  <span
                    data-cy="submission-status"
                    className={`px-3 py-1 rounded-full text-sm font-semibold ${
                      STATUS_STYLES[submission.status] || STATUS_STYLES.removed
                    }`}
                  >
                    {STATUS_LABELS[submission.status] || submission.status}
                  </span>
                </div>

                <p className="text-sm opacity-80">
                  Submitted:{" "}
                  {new Date(submission.uploadDate).toLocaleDateString()}
                </p>

                {submission.imageUrl && (
                  <p className="text-xs opacity-70 mt-3">
                    Click image to enlarge
                  </p>
                )}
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
          aria-label="Submission image preview"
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
              alt={`Submission ${selectedImage.id}`}
              className="max-h-[80vh] max-w-full mx-auto object-contain rounded-lg"
            />

            <p className="text-white text-center mt-4">
              Submission #{selectedImage.id}
              {" — "}
              {STATUS_LABELS[selectedImage.status] || selectedImage.status}
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
