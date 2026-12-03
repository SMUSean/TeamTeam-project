/**
 * @file AdminModeration.jsx
 * @description Admin page for moderating user-submitted images. This component allows admins to review and approve or reject images.
 * @author Lee Jonah
 */


import { useState, useEffect } from "react";
import fernImage from "../assets/fern.png";
import heronImage from "../assets/heron.jpg";
import lakeImage from "../assets/lake.jpg";

const mockImages = [
  {
    id: 1,
    imageUrl: fernImage,
    username: "WoodlandUser",
    uploadDate: "2026-12-01",
  },
  {
    id: 2,
    imageUrl: heronImage,
    username: "NatureLover",
    uploadDate: "2026-12-02",
  },
  {
    id: 3,
    imageUrl: lakeImage,
    username: "ForestWalker",
    uploadDate: "2026-12-03",
  },
];

export default function AdminModeration() {
  const [pendingImages, setPendingImages] = useState(mockImages);
  const [selectedImage, setSelectedImage] = useState(null);
  const [imageToReject, setImageToReject] = useState(null);
  const [message, setMessage] = useState("");

  function handleApprove(id) {
    setPendingImages((previous) =>
      previous.filter((image) => image.id !== id)
    );

    setMessage("Image approved successfully.");
  }

  function handleReject(id) {
    setPendingImages((previous) =>
      previous.filter((image) => image.id !== id)
    );

    setImageToReject(null);
    setMessage("Image rejected successfully.");
  }

  // Close dialogs when Escape is pressed
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setSelectedImage(null);
        setImageToReject(null);
      }
    }

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  // Automatically clear feedback messages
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

      <p className="text-sm mb-6 opacity-70">
        Development preview — moderation actions are simulated.
      </p>

      {/* Feedback message */}
      {message && (
        <div
          role="status"
          className="mb-6 p-4 rounded-lg bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100"
        >
          {message}
        </div>
      )}

      <h2 className="text-xl font-semibold mb-4">
        Pending Images ({pendingImages.length})
      </h2>

      {/* Pending images */}
      {pendingImages.length === 0 ? (
        <div className="border rounded-lg p-10 text-center bg-light-background dark:bg-dark-background">
          <h3 className="text-lg font-semibold mb-2">
            No pending images
          </h3>

          <p>All submitted images have been reviewed.</p>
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
              <button
                type="button"
                onClick={() => setSelectedImage(image)}
                aria-label={`Preview image submitted by ${image.username}`}
                className="block w-full overflow-hidden cursor-pointer"
              >
                <img
                  src={image.imageUrl}
                  alt={`Submission by ${image.username}`}
                  className="w-full h-56 object-cover hover:scale-105 transition-transform duration-300"
                />
              </button>

              <div className="p-4">
                <p className="text-xs opacity-70 mb-3">
                  Click image to enlarge
                </p>

                <p className="font-semibold">
                  Uploaded by: {image.username}
                </p>

                <p className="text-sm mt-1 opacity-80">
                  Submitted: {image.uploadDate}
                </p>

                <div className="flex gap-3 mt-5">
                  <button
                    type="button"
                    data-cy="approve-image"
                    onClick={() => handleApprove(image.id)}
                    className="flex-1 bg-green-700 hover:bg-green-800 text-white rounded-md px-4 py-2 cursor-pointer transition-colors"
                  >
                    Approve
                  </button>

                  <button
                    type="button"
                    data-cy="reject-image"
                    onClick={() => setImageToReject(image)}
                    className="flex-1 bg-red-700 hover:bg-red-800 text-white rounded-md px-4 py-2 cursor-pointer transition-colors"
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
          onClick={() => setImageToReject(null)}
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
                onClick={() => setImageToReject(null)}
                className="border rounded-md px-4 py-2 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                data-cy="confirm-rejection"
                onClick={() => handleReject(imageToReject.id)}
                className="bg-red-700 hover:bg-red-800 text-white rounded-md px-4 py-2 cursor-pointer"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
