/**
 * @file Gallery.jsx
 * @description Public gallery, authenticated uploads and administrator removal.
 * @author Aaron Jayawardana, Ashesh Pahari, Samson Mate, Jaden Eisenhauer, Lee Jonah
 */
import React, { useEffect, useState, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { FaLock, FaUser } from "react-icons/fa";
import "./Gallery.css";
import VerifiedGallery from "../Components/VerifiedGallery";
import UploadSection from "../Components/UploadSection";
import { getCurrentUser } from "../utils/auth";
import {
  getCachedGalleryImages,
  fetchAndCacheGalleryImages,
  removeCachedGalleryImage,
} from "../utils/assetCache";
const MAX_STORAGE = 100 * 1024 * 1024;
function Gallery() {
  const location = useLocation();
  const [verifiedImages, setVerifiedImages] = useState(
    () => getCachedGalleryImages() || [],
  );
  const [images, setImages] = useState([]);
  const [totalSize, setTotalSize] = useState(0);
  const [currentUser, setCurrentUser] = useState(() => getCurrentUser());
  const [removalMessage, setRemovalMessage] = useState("");
  const currentUserRef = useRef(currentUser);
  const imagesRef = useRef(images);
  const removedUrls = useRef(new Set());
  useEffect(() => {
    imagesRef.current = images;
  }, [images]);
  useEffect(() => {
    let expirationTimer;
    function updateAuth() {
      window.clearTimeout(expirationTimer);
      const user = getCurrentUser();
      if (currentUserRef.current?.UID !== user?.UID) {
        imagesRef.current.forEach((img) => URL.revokeObjectURL(img.data));
        imagesRef.current = [];
        setImages([]);
        setTotalSize(0);
      }
      currentUserRef.current = user;
      setCurrentUser(user);
      if (user)
        expirationTimer = window.setTimeout(
          updateAuth,
          Math.max(0, user.exp * 1000 - Date.now()),
        );
    }
    updateAuth();
    window.addEventListener("authChanged", updateAuth);
    window.addEventListener("focus", updateAuth);
    return () => {
      window.removeEventListener("authChanged", updateAuth);
      window.removeEventListener("focus", updateAuth);
      window.clearTimeout(expirationTimer);
    };
  }, []);
  useEffect(
    () => () => {
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.data));
    },
    [],
  );
  useEffect(() => {
    if (location.pathname.toLowerCase() !== "/gallery") return;
    let active = true;
    fetchAndCacheGalleryImages()
      .then((imgs) => {
        if (active)
          setVerifiedImages(
            imgs.filter((img) => !removedUrls.current.has(img.imageUrl)),
          );
      })
      .catch((err) => console.error("Failed to fetch verified images:", err));
    return () => {
      active = false;
    };
  }, [location.pathname]);
  async function handleRemoveApproved(imageUrl) {
    setRemovalMessage("");
    const token = sessionStorage.getItem("token");
    if (!token || getCurrentUser()?.userType !== "admin")
      throw new Error("Administrator access required.");
    const prefix = "/api/gallery/approved/";
    if (typeof imageUrl !== "string" || !imageUrl.startsWith(prefix))
      throw new Error("Invalid gallery image URL.");
    const filename = decodeURIComponent(imageUrl.slice(prefix.length));
    if (!filename || /[\\/]/.test(filename))
      throw new Error("Invalid image filename.");
    const res = await fetch(
      `/api/admin/images/approved/${encodeURIComponent(filename)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      },
    );
    const result = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(
        result.error || "Image removal failed. Refresh before retrying.",
      );
    removedUrls.current.add(imageUrl);
    removeCachedGalleryImage(imageUrl);
    setVerifiedImages((previous) =>
      previous.filter((img) => img.imageUrl !== imageUrl),
    );
    setRemovalMessage(result.message || "Image removed successfully.");
  }
  const handleFileChange = (event) => {
    if (!getCurrentUser()) {
      alert("You must be signed in to upload images.");
      return;
    }
    const files = Array.from(event.target.files || []);
    if (!files.length) return;
    const addedSize = files.reduce((sum, file) => sum + file.size, 0);
    if (totalSize + addedSize > MAX_STORAGE) {
      alert("Cannot upload: storage limit exceeded (100 MB max)");
      return;
    }
    const newItems = files.map((file) => ({
      file,
      data: URL.createObjectURL(file),
      size: file.size,
    }));
    setImages((prev) => [...prev, ...newItems]);
    setTotalSize((prev) => prev + addedSize);
    event.target.value = "";
  };
  const removeImage = (index) => {
    const image = images[index];
    if (!image) return;
    URL.revokeObjectURL(image.data);
    setTotalSize((prev) => prev - image.size);
    setImages((prev) => prev.filter((_, i) => i !== index));
  };
  const handleSubmit = async () => {
    if (!getCurrentUser()) {
      alert("You must be signed in to upload images.");
      return;
    }
    if (images.length === 0) {
      alert("No images to submit!");
      return;
    }
    if (totalSize > MAX_STORAGE) {
      alert("Total images exceed storage limit (100 MB). Remove some images.");
      return;
    }
    try {
      const formData = new FormData();
      images.forEach((img, idx) =>
        formData.append("images", img.file, img.file.name || `upload-${idx}`),
      );
      const res = await fetch("/api/gallery/uploads", {
        method: "POST",
        headers: { Authorization: `Bearer ${sessionStorage.getItem("token")}` },
        body: formData,
      });
      const result = await res.json();
      if (!res.ok) {
        alert(result.message || result.error || "Image upload failed.");
        return;
      }
      alert(result.message || "Images submitted successfully.");
      if (currentUserRef.current?.UID === currentUser?.UID) {
        setImages((previous) =>
          previous.filter((img) => !images.includes(img)),
        );
        setTotalSize((previous) => Math.max(0, previous - totalSize));
      }
      images.forEach((img) => URL.revokeObjectURL(img.data));
    } catch (error) {
      console.error("Upload error:", error);
      alert("An error occurred during submission.");
    }
  };
  const onDragEnd = (result) => {
    if (!result.destination) return;
    const reordered = Array.from(images);
    const [removed] = reordered.splice(result.source.index, 1);
    reordered.splice(result.destination.index, 0, removed);
    setImages(reordered);
  };
  return (
    <div className="Gallery relative min-h-screen text-center pt-10 pb-16 text-light-text dark:text-dark-text">
      {removalMessage && (
        <p
          role="status"
          className="mx-auto max-w-xl p-3 rounded-lg bg-green-100 text-green-900"
        >
          {removalMessage}
        </p>
      )}
      <VerifiedGallery
        images={verifiedImages}
        canRemove={currentUser?.userType === "admin"}
        onRemoveApproved={handleRemoveApproved}
      />
      {currentUser ? (
        <>
          <div
            data-cy="authenticated-upload"
            className="max-w-xl mx-auto mt-12 px-6 py-4 rounded-xl bg-light-background dark:bg-[var(--mainColor-dark)] shadow-md"
          >
            <div className="flex items-center justify-center gap-2">
              <FaUser size={16} />
              <p>
                Signed in as{" "}
                <span className="font-semibold">{currentUser.username}</span>
              </p>
            </div>
            <p className="text-sm mt-2 opacity-80">
              Submitted images require administrator approval before appearing
              in the public gallery.
            </p>
          </div>
          <UploadSection
            totalSize={totalSize}
            images={images}
            onChangeFiles={handleFileChange}
            onSubmit={handleSubmit}
            onRemove={removeImage}
            onDragEnd={onDragEnd}
          />
        </>
      ) : (
        <section
          data-cy="upload-login-required"
          className="max-w-xl mx-auto mt-12 px-8 py-10 rounded-2xl shadow-xl bg-light-background dark:bg-[var(--mainColor-dark)]"
        >
          <FaLock size={32} className="mx-auto mb-4 opacity-80" />
          <h2 className="text-3xl font-semibold mb-4">Upload Images</h2>
          <h3 className="text-xl font-semibold mb-3">
            Sign in to submit images
          </h3>
          <p className="mb-6">
            You must be signed in to upload images to the Woodland Conservation
            gallery.
          </p>
          <Link
            to="/login"
            className="inline-block bg-[#6D3D86] hover:bg-[#58306d] text-white font-semibold px-8 py-3 rounded-lg transition-colors"
          >
            Log In
          </Link>
          <p className="mt-4 text-sm">
            Don't have an account?{" "}
            <Link to="/signup" className="font-semibold underline">
              Sign Up
            </Link>
          </p>
        </section>
      )}
    </div>
  );
}
export default Gallery;
