/**
 * VerifiedGallery Component - Saint Margaret's Bay Area Gallery
 * Displays approved images in a responsive grid and lightbox,
 * including uploader information when available.
 * @author Samson Mate (A00476626), Ashesh Pahari, Lee Jonah
 */
import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import ImageCard from "./ImageCard";
import "./VerifiedGallery.css";

export default function VerifiedGallery({ images }) {
  const [selectedImage, setSelectedImage] = useState(null);

  // Accept legacy URL strings as well as image metadata objects.
  const galleryImages = images.map((image) =>
    typeof image === "string"
      ? { imageUrl: image, username: null }
      : image
  );

  useEffect(() => {
    if (!selectedImage) return;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setSelectedImage(null);
    };
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedImage]);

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
            onClick={() => setSelectedImage(image)}
            aria-label={`Enlarge gallery image ${idx + 1}`}
            className="cursor-pointer text-left"
          >
            <ImageCard src={image.imageUrl} alt={`Verified ${idx + 1}`} />
          </button>
        ))}
      </div>

      {selectedImage && createPortal(
        <div
          className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/85 p-4"
          onClick={() => setSelectedImage(null)}
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Enlarged gallery image"
            className="relative flex items-center justify-center max-w-full"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSelectedImage(null)}
              aria-label="Close enlarged image"
              className="absolute -top-10 right-0 text-white text-3xl font-bold hover:text-gray-300"
            >
              &times;
            </button>
            <div className="flex flex-col items-center gap-3">
              <img
                src={selectedImage.imageUrl}
                alt="Enlarged gallery photograph"
                className="max-w-full max-h-[80vh] w-auto h-auto object-contain rounded-lg shadow-2xl"
              />
              <div className="text-center text-white">
                <p className="text-sm text-gray-300">Uploaded by</p>
                <p className="text-lg font-semibold" data-cy="image-uploader">
                  {selectedImage.username || "Unknown"}
                </p>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </section>
  );
}
