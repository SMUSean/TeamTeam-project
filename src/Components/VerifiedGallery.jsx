/**
 * VerifiedGallery Component - Saint Margaret's Bay Area Gallery
 * @author Samson Mate (A00476626), Ashesh Pahari, Lee Jonah
 */
import React, { useEffect, useState, useRef } from "react";
import { createPortal } from "react-dom";
import ImageCard from "./ImageCard";
import "./VerifiedGallery.css";

export default function VerifiedGallery({
  images,
  canRemove = false,
  onRemoveApproved,
}) {
  const [selectedImage, setSelectedImage] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const galleryImages = images.map((image) =>
    typeof image === "string" ? { imageUrl: image, username: null } : image,
  );

  function closeImage() {
    if (busy.current) return;
    setSelectedImage(null);
    setConfirming(false);
    setError("");
  }

  useEffect(() => {
    if (!selectedImage) return;
    const handleKeyDown = (event) => {
      if (event.key !== "Escape" || busy.current) return;
      if (confirming) setConfirming(false);
      else closeImage();
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedImage, confirming]);

  useEffect(() => {
    if (!canRemove) setConfirming(false);
  }, [canRemove]);

  async function confirmRemoval() {
    if (!canRemove || !selectedImage || !onRemoveApproved || busy.current)
      return;
    busy.current = true;
    setProcessing(true);
    setError("");
    try {
      await onRemoveApproved(selectedImage.imageUrl);
      setSelectedImage(null);
    } catch (err) {
      setError(err.message || "Image removal failed.");
    } finally {
      busy.current = false;
      setProcessing(false);
      setConfirming(false);
    }
  }

  return (
    <section className="centered-section p-10 md:p-14 rounded-2xl shadow-xl mt-6 w-full max-w-7xl mx-auto">
      <div
        id="header-bg"
        className="bg-light-background dark:bg-[var(--mainColor-dark)] backdrop-blur-md rounded-xl p-6 inline-block mb-10 ring-1 ring-white/20"
      >
        <h2 className="text-3xl font-semibold">Gallery Photos</h2>
      </div>
      <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 w-full max-w-7xl mx-auto px-4 sm:px-6 md:px-10">
        {galleryImages.map((image, idx) => (
          <button
            key={image.imageUrl}
            type="button"
            onClick={() => {
              setError("");
              setConfirming(false);
              setSelectedImage(image);
            }}
            aria-label={`Enlarge gallery image ${idx + 1}`}
            className="cursor-pointer text-left"
          >
            <ImageCard src={image.imageUrl} alt={`Verified ${idx + 1}`} />
          </button>
        ))}
      </div>
      {selectedImage &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/85 p-4"
            onClick={closeImage}
            role="presentation"
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Enlarged gallery image"
              className="relative flex items-center justify-center max-w-full max-h-full overflow-y-auto"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex flex-col items-center gap-3 p-2">
                <button
                  type="button"
                  onClick={closeImage}
                  disabled={processing}
                  aria-label="Close enlarged image"
                  className="self-end text-white text-3xl font-bold hover:text-gray-300"
                >
                  &times;
                </button>
                <img
                  src={selectedImage.imageUrl}
                  alt="Enlarged gallery photograph"
                  className={`max-w-full ${canRemove ? "max-h-[60vh]" : "max-h-[80vh]"} w-auto h-auto object-contain rounded-lg shadow-2xl`}
                />
                <div className="text-center text-white">
                  <p className="text-sm text-gray-300">Uploaded by</p>
                  <p className="text-lg font-semibold" data-cy="image-uploader">
                    {selectedImage.username || "Unknown"}
                  </p>
                </div>
                {error && (
                  <p role="alert" className="text-red-300">
                    {error}
                  </p>
                )}
                {canRemove && onRemoveApproved && !confirming && (
                  <button
                    type="button"
                    data-cy="remove-approved-image"
                    disabled={processing}
                    onClick={() => {
                      setError("");
                      setConfirming(true);
                    }}
                    className="bg-red-700 hover:bg-red-800 text-white px-4 py-2 rounded-lg"
                  >
                    {processing ? "Removing..." : "Remove Image"}
                  </button>
                )}
                {confirming && canRemove && (
                  <div className="bg-white text-gray-900 rounded-lg p-4 max-w-sm text-center">
                    <h3 className="font-semibold">Remove this image?</h3>
                    <p className="text-sm my-3">
                      This photograph will be permanently removed from the
                      public gallery. This action cannot be undone.
                    </p>
                    <div className="flex justify-center gap-3">
                      <button
                        type="button"
                        data-cy="cancel-image-removal"
                        disabled={processing}
                        onClick={() => setConfirming(false)}
                        className="border rounded-lg px-4 py-2"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        data-cy="confirm-image-removal"
                        disabled={processing}
                        onClick={confirmRemoval}
                        className="bg-red-700 text-white rounded-lg px-4 py-2 disabled:opacity-50"
                      >
                        {processing ? "Removing..." : "Remove Image"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </section>
  );
}
