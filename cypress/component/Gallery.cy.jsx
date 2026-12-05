/**
 * ============================================================
 * Gallery Page Component Tests – Saint Margaret's Bay Area Gallery
 * ------------------------------------------------------------
 * Component tests for the main Gallery page.
 *
 * Test Coverage:
 *  - Component rendering
 *  - Approved image retrieval and caching
 *  - Authentication and upload restrictions
 *  - File selection and size validation
 *  - Image removal
 *  - Upload submission
 *  - API and network error handling
 *
 * @author Test Suite, Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

import React from "react";
import { MemoryRouter } from "react-router-dom";
import Gallery from "../../src/pages/Gallery";
import "../../src/index.css";

describe("Gallery Page Component", () => {
  const mockVerifiedImages = [
    {
      imageUrl: "/api/gallery/approved/image1.jpg",
      username: "WoodlandUser",
    },
    {
      imageUrl: "/api/gallery/approved/image2.jpg",
      username: "NatureLover",
    },
    {
      imageUrl: "/api/gallery/approved/image3.jpg",
      username: null,
    },
  ];

  const cacheKey = "woodland_gallery_images_v2";

  function createTestToken(expired = false, userType = "user") {
    const now = Math.floor(Date.now() / 1000);

    const header = {
      alg: "HS256",
      typ: "JWT",
    };

    const payload = {
      userType: userType,
      username: "CypressTestUser",
      UID: 99999,
      iat: now - 7200,
      exp: expired ? now - 3600 : now + 3600,
    };

    function encode(value) {
      return btoa(JSON.stringify(value))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    }

    return `${encode(header)}.${encode(payload)}.testsignature`;
  }

  beforeEach(() => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem(cacheKey);
      win.sessionStorage.setItem("token", createTestToken());

      cy.stub(win, "alert").as("alertStub");
    });

    // Simulate the approved image list.
    cy.intercept("GET", "/api/gallery/approved", {
      statusCode: 200,
      body: {
        images: mockVerifiedImages,
      },
    }).as("getVerifiedImages");

    // Return a real image for each approved image URL.
    cy.intercept("GET", "/api/gallery/approved/*", {
      statusCode: 200,
      headers: {
        "content-type": "image/png",
      },
      fixture: "moderation-preview.png,null",
    }).as("getApprovedImage");

    // Prevent component tests from making real uploads.
    cy.intercept("POST", "/api/gallery/uploads", {
      statusCode: 200,
      body: {
        message: "Images submitted successfully.",
      },
    }).as("uploadImages");

    // Prevent component tests from performing real image removals.
    cy.intercept("DELETE", "/api/admin/images/approved/*", {
      statusCode: 200,
      body: {
        message: "Image removed successfully.",
      },
    }).as("removeApprovedImage");
  });

  afterEach(() => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
      win.sessionStorage.removeItem(cacheKey);
    });
  });

  function mountGallery() {
    cy.mount(
      <MemoryRouter initialEntries={["/gallery"]}>
        <Gallery />
      </MemoryRouter>,
    );
  }

  function selectImage() {
    cy.get('input[type="file"]').selectFile(
      "cypress/fixtures/moderation-preview.png",
    );
  }

  function selectMultipleImages() {
    cy.get('input[type="file"]').selectFile([
      "cypress/fixtures/moderation-preview.png",
      "cypress/fixtures/moderation-preview.png",
      "cypress/fixtures/moderation-preview.png",
    ]);
  }

  function createSizedFile(size, fileName) {
    return {
      contents: Cypress.Buffer.alloc(size),
      fileName,
      mimeType: "image/jpeg",
    };
  }

  // Test 1: Render Gallery and UploadSection.
  it("should render Gallery component with child components", () => {
    mountGallery();

    cy.contains("h2", "Gallery Photos").should("be.visible");

    cy.contains("h2", "Upload Images").should("be.visible");

    cy.get('input[type="file"]').should("be.visible");
  });

  // Test 2: Retrieve approved images.
  it("should fetch verified images on mount", () => {
    mountGallery();

    cy.wait("@getVerifiedImages").its("response.statusCode").should("eq", 200);
  });

  // Test 3: Display approved images.
  it("should display verified images after fetching", () => {
    mountGallery();

    cy.wait("@getVerifiedImages");

    cy.get('img[alt^="Verified"]').should(
      "have.length",
      mockVerifiedImages.length,
    );

    mockVerifiedImages.forEach((image, index) => {
      cy.get('img[alt^="Verified"]')
        .eq(index)
        .should("have.attr", "src", image.imageUrl);
    });
  });

  // Test 4: Empty approved gallery.
  it("should handle empty verified images array", () => {
    cy.intercept("GET", "/api/gallery/approved", {
      statusCode: 200,
      body: {
        images: [],
      },
    }).as("emptyGallery");

    mountGallery();

    cy.wait("@emptyGallery");

    cy.contains("h2", "Gallery Photos").should("be.visible");

    cy.get('img[alt^="Verified"]').should("not.exist");
  });

  // Test 5: Gallery retrieval failure.
  it("should handle API fetch errors gracefully", () => {
    cy.intercept("GET", "/api/gallery/approved", {
      statusCode: 500,
      body: {
        error: "Could not retrieve verified images.",
      },
    }).as("failedGallery");

    cy.window().then((win) => {
      cy.stub(win.console, "error").as("consoleError");
    });

    mountGallery();

    cy.wait("@failedGallery");

    cy.contains("h2", "Gallery Photos").should("be.visible");

    cy.contains("h2", "Upload Images").should("be.visible");

    cy.get("@consoleError").should("have.been.called");
  });

  // Test 6: Select an image.
  it("should handle file selection and update state", () => {
    mountGallery();

    selectImage();

    cy.get('img[alt^="Uploaded"]')
      .should("have.length", 1)
      .and(($img) => {
        expect($img[0].naturalWidth).to.be.greaterThan(0);
      });

    cy.get("#submit-button").should("be.visible");
  });

  // Test 7: Update displayed file size.
  it("should update total size when files are selected", () => {
    mountGallery();

    cy.get('input[type="file"]').selectFile(
      createSizedFile(1024 * 1024, "test.jpg"),
    );

    cy.contains("Total size: 1.00 MB").should("be.visible");
  });

  // Test 8: Reject oversized files.
  it("should prevent upload when size limit is exceeded", () => {
    mountGallery();

    cy.window().then((win) => {
      const oversizedFile = new win.File(
        [new Uint8Array(101 * 1024 * 1024)],
        "huge.jpg",
        { type: "image/jpeg" },
      );

      const dataTransfer = new win.DataTransfer();
      dataTransfer.items.add(oversizedFile);

      cy.get('input[type="file"]')
        .then(($input) => {
          $input[0].files = dataTransfer.files;
        })
        .trigger("change");
    });

    cy.get("@alertStub").should(
      "have.been.calledWith",
      "Cannot upload: storage limit exceeded (100 MB max)",
    );

    cy.get('img[alt^="Uploaded"]').should("not.exist");

    cy.get("#submit-button").should("not.exist");

    cy.get("@uploadImages.all").should("have.length", 0);
  });

  // Test 9: Remove selected images.
  it("should allow removing uploaded images", () => {
    mountGallery();

    selectImage();

    cy.get('img[alt^="Uploaded"]').should("have.length", 1);

    cy.get('button[aria-label="Remove image"]').click();

    cy.get('img[alt^="Uploaded"]').should("not.exist");

    cy.contains("No images uploaded yet.").should("be.visible");

    cy.contains("Total size: 0.00 MB").should("be.visible");
  });

  // Test 10: Structure used for drag-and-drop.
  it("should render multiple selected images in the upload grid", () => {
    mountGallery();

    selectMultipleImages();

    cy.get('img[alt^="Uploaded"]').should("have.length", 3);

    cy.contains("h2", "Your Images")
      .closest("div")
      .find(".grid")
      .should("exist");
  });

  // Test 11: Successful authenticated submission.
  it("should submit images successfully", () => {
    mountGallery();

    selectImage();

    cy.get("#submit-button").click();

    cy.wait("@uploadImages").then((interception) => {
      expect(interception.response.statusCode).to.equal(200);

      expect(interception.request.headers.authorization).to.match(/^Bearer .+/);

      expect(interception.request.headers["content-type"]).to.include(
        "multipart/form-data",
      );
    });

    cy.get("@alertStub").should(
      "have.been.calledWith",
      "Images submitted successfully.",
    );

    cy.contains("No images uploaded yet.").should("be.visible");

    cy.get('img[alt^="Uploaded"]').should("not.exist");

    cy.contains("Total size: 0.00 MB").should("be.visible");

    // Pending submissions should not enter the approved gallery.
    cy.get('img[alt^="Verified"]').should(
      "have.length",
      mockVerifiedImages.length,
    );
  });

  // Test 12: Upload API failure.
  it("should handle upload API errors", () => {
    cy.intercept("POST", "/api/gallery/uploads", {
      statusCode: 500,
      body: {
        error: "Server error",
      },
    }).as("failedUpload");

    mountGallery();

    selectImage();

    cy.get("#submit-button").click();

    cy.wait("@failedUpload");

    cy.get("@alertStub").should("have.been.called");

    // Preserve the selected image so submission can be retried.
    cy.get('img[alt^="Uploaded"]').should("have.length", 1);

    cy.get("#submit-button").should("be.visible");
  });

  // Test 13: Upload network failure.
  it("should handle network errors during upload", () => {
    cy.intercept("POST", "/api/gallery/uploads", {
      forceNetworkError: true,
    }).as("networkFailure");

    cy.window().then((win) => {
      cy.stub(win.console, "error").as("consoleError");
    });

    mountGallery();

    selectImage();

    cy.get("#submit-button").click();

    cy.wait("@networkFailure");

    cy.get("@alertStub").should(
      "have.been.calledWith",
      "An error occurred during submission.",
    );

    cy.get("@consoleError").should("have.been.called");

    cy.get('img[alt^="Uploaded"]').should("have.length", 1);
  });

  // Test 14: No selected images.
  it("should prevent submission when no images are selected", () => {
    mountGallery();

    cy.get("#submit-button").should("not.exist");

    cy.get("@uploadImages.all").should("have.length", 0);
  });

  // Test 15: Multiple file selection.
  it("should handle multiple file selection", () => {
    mountGallery();

    selectMultipleImages();

    cy.get('img[alt^="Uploaded"]').should("have.length", 3);
  });

  // Test 16: Combined file size.
  it("should update total size correctly with multiple files", () => {
    mountGallery();

    cy.get('input[type="file"]').selectFile([
      createSizedFile(1024 * 1024, "test1.jpg"),
      createSizedFile(2 * 1024 * 1024, "test2.jpg"),
    ]);

    cy.contains("Total size: 3.00 MB").should("be.visible");
  });

  // Test 17: Unauthenticated users.
  it("should allow unauthenticated users to view but not upload images", () => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
    });

    mountGallery();

    cy.wait("@getVerifiedImages");

    cy.get('img[alt^="Verified"]').should("have.length", 3);

    cy.get('[data-cy="upload-login-required"]').should("be.visible");

    cy.get('input[type="file"]').should("not.exist");

    cy.get("#submit-button").should("not.exist");
  });

  // Test 18: Authenticated username.
  it("should display the authenticated uploader username", () => {
    mountGallery();

    cy.get('[data-cy="authenticated-upload"]')
      .should("be.visible")
      .and("contain.text", "CypressTestUser");

    cy.get('input[type="file"]').should("be.visible");

    cy.get('[data-cy="upload-login-required"]').should("not.exist");
  });

  // Test 19: Expired session.
  it("should prevent uploads when the authentication token has expired", () => {
    cy.window().then((win) => {
      win.sessionStorage.setItem("token", createTestToken(true));
    });

    mountGallery();

    cy.get('[data-cy="upload-login-required"]').should("be.visible");

    cy.get('input[type="file"]').should("not.exist");

    cy.get("#submit-button").should("not.exist");
  });

  // Test 20: Loss of authentication.
  it("should remove upload access and clear selected images when authentication is lost", () => {
    mountGallery();

    selectImage();

    cy.get('img[alt^="Uploaded"]').should("have.length", 1);

    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
      win.dispatchEvent(new win.Event("authChanged"));
    });

    cy.get('[data-cy="upload-login-required"]').should("be.visible");

    cy.get('input[type="file"]').should("not.exist");

    cy.get('img[alt^="Uploaded"]').should("not.exist");

    // Restore authentication and verify the old selection is gone.
    cy.window().then((win) => {
      win.sessionStorage.setItem("token", createTestToken());
      win.dispatchEvent(new win.Event("authChanged"));
    });

    cy.get('input[type="file"]').should("be.visible");

    cy.contains("No images uploaded yet.").should("be.visible");

    cy.contains("Total size: 0.00 MB").should("be.visible");
  });

  // Test 21: Cached gallery fallback.
  it("should display cached gallery images when retrieval fails", () => {
    cy.window().then((win) => {
      win.sessionStorage.setItem(cacheKey, JSON.stringify(mockVerifiedImages));
    });

    cy.intercept("GET", "/api/gallery/approved", {
      statusCode: 500,
      body: {
        error: "Could not retrieve verified images.",
      },
    }).as("failedGallery");

    mountGallery();

    cy.wait("@failedGallery");

    cy.get('img[alt^="Verified"]').should("have.length", 3);

    cy.get('img[alt^="Verified"]').first().click();

    cy.get('[data-cy="image-uploader"]').should("have.text", "WoodlandUser");
  });

  // Test 22: Replace stale cached gallery data.
  it("should replace cached images with the latest approved images", () => {
    const staleImages = [
      {
        imageUrl: "/api/gallery/approved/old-image.jpg",
        username: "OldUploader",
      },
    ];

    cy.window().then((win) => {
      win.sessionStorage.setItem(cacheKey, JSON.stringify(staleImages));
    });

    mountGallery();

    cy.wait("@getVerifiedImages");

    cy.get('img[alt^="Verified"]').should("have.length", 3);

    cy.get('img[src="/api/gallery/approved/old-image.jpg"]').should(
      "not.exist",
    );

    cy.window().should((win) => {
      const cached = JSON.parse(win.sessionStorage.getItem(cacheKey));

      expect(cached).to.deep.equal(mockVerifiedImages);
    });
  });
  // Helpers for administrator removal tests.

  const removeButton = '[data-cy="remove-approved-image"]';
  const confirmButton = '[data-cy="confirm-image-removal"]';
  const cancelButton = '[data-cy="cancel-image-removal"]';

  function mountAsAdmin(expired = false) {
    cy.window().then((win) => {
      win.sessionStorage.setItem("token", createTestToken(expired, "admin"));
    });

    mountGallery();

    cy.wait("@getVerifiedImages");
  }

  function openApprovedImage(imageUrl) {
    cy.get('img[alt^="Verified"]')
      .filter(`[src="${imageUrl}"]`)
      .should("be.visible")
      .click();
  }

  function confirmApprovedRemoval(imageUrl) {
    openApprovedImage(imageUrl);

    cy.get(removeButton).should("be.visible").click();

    cy.get(confirmButton).should("be.visible").click();
  }

  // Test 23: Administrator removal controls.
  it("should display approved image removal controls for administrators", () => {
    mountAsAdmin();

    openApprovedImage(mockVerifiedImages[0].imageUrl);

    cy.get(removeButton).should("be.visible").and("not.be.disabled");

    cy.get("@removeApprovedImage.all").should("have.length", 0);
  });

  // Test 24: Regular user removal restrictions.
  it("should hide approved image removal controls from regular users", () => {
    mountGallery();

    cy.wait("@getVerifiedImages");

    openApprovedImage(mockVerifiedImages[0].imageUrl);

    cy.get(removeButton).should("not.exist");
    cy.get(confirmButton).should("not.exist");

    cy.get('[data-cy="image-uploader"]').should("have.text", "WoodlandUser");

    cy.get("@removeApprovedImage.all").should("have.length", 0);
  });

  // Test 25: Unauthenticated removal restrictions.
  it("should hide approved image removal controls from unauthenticated users", () => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
    });

    mountGallery();

    cy.wait("@getVerifiedImages");

    openApprovedImage(mockVerifiedImages[0].imageUrl);

    cy.get(removeButton).should("not.exist");
    cy.get(confirmButton).should("not.exist");

    cy.get('img[alt="Enlarged gallery photograph"]').should("be.visible");

    cy.get("@removeApprovedImage.all").should("have.length", 0);
  });

  // Test 26: Expired administrator session.
  it("should hide removal controls when the administrator token has expired", () => {
    mountAsAdmin(true);

    openApprovedImage(mockVerifiedImages[0].imageUrl);

    cy.get(removeButton).should("not.exist");
    cy.get(confirmButton).should("not.exist");

    cy.get("@removeApprovedImage.all").should("have.length", 0);
  });

  // Test 27: Cancel removal.
  it("should preserve approved images without sending a request when removal is cancelled", () => {
    mountAsAdmin();

    openApprovedImage(mockVerifiedImages[0].imageUrl);

    cy.get(removeButton).click();

    cy.contains("h3", "Remove this image?").should("be.visible");

    cy.get(cancelButton).click();

    cy.get(confirmButton).should("not.exist");
    cy.get(removeButton).should("be.visible");

    cy.get('img[alt^="Verified"]').should("have.length", 3);

    cy.get("@removeApprovedImage.all").should("have.length", 0);

    cy.window().should((win) => {
      const cached = JSON.parse(win.sessionStorage.getItem(cacheKey));

      expect(cached).to.deep.equal(mockVerifiedImages);
    });
  });

  // Test 28: Successful authenticated removal.
  it("should send an authenticated DELETE request and remove the correct photograph", () => {
    // Use unique URLs to avoid interference from the
    // module-level removed image cache in other tests.
    const removalImages = [
      {
        imageUrl: "/api/gallery/approved/removal-success.jpg",
        username: "WoodlandUser",
      },
      ...mockVerifiedImages,
    ];

    cy.intercept("GET", "/api/gallery/approved", {
      statusCode: 200,
      body: {
        images: removalImages,
      },
    }).as("getVerifiedImages");

    mountAsAdmin();

    confirmApprovedRemoval(removalImages[0].imageUrl);

    cy.wait("@removeApprovedImage").then((interception) => {
      expect(interception.request.method).to.equal("DELETE");

      expect(new URL(interception.request.url).pathname).to.equal(
        "/api/admin/images/approved/removal-success.jpg",
      );

      expect(interception.response.statusCode).to.equal(200);

      cy.window().then((win) => {
        expect(interception.request.headers.authorization).to.equal(
          `Bearer ${win.sessionStorage.getItem("token")}`,
        );
      });
    });

    cy.get('[role="dialog"]').should("not.exist");

    cy.get('[role="status"]').should(
      "contain.text",
      "Image removed successfully.",
    );

    cy.get('img[src="/api/gallery/approved/removal-success.jpg"]').should(
      "not.exist",
    );

    cy.get('img[alt^="Verified"]').should("have.length", 3);

    // Verify unrelated images remain unaffected.
    mockVerifiedImages.forEach((image) => {
      cy.get(`img[src="${image.imageUrl}"]`).should("exist");
    });

    cy.get("@removeApprovedImage.all").should("have.length", 1);
  });

  // Test 29: Cache synchronization.
  it("should remove deleted photographs from the gallery cache", () => {
    const removalImages = [
      {
        imageUrl: "/api/gallery/approved/cache-removal.jpg",
        username: "NatureLover",
      },
      ...mockVerifiedImages,
    ];

    cy.intercept("GET", "/api/gallery/approved", {
      statusCode: 200,
      body: {
        images: removalImages,
      },
    }).as("getVerifiedImages");

    mountAsAdmin();

    // Confirm the photograph is initially cached.
    cy.window().should((win) => {
      const cached = JSON.parse(win.sessionStorage.getItem(cacheKey));

      expect(cached).to.deep.equal(removalImages);
    });

    confirmApprovedRemoval(removalImages[0].imageUrl);

    cy.wait("@removeApprovedImage");

    cy.get('[role="dialog"]').should("not.exist");

    cy.get('img[src="/api/gallery/approved/cache-removal.jpg"]').should(
      "not.exist",
    );

    // Confirm the cache contains only the remaining images.
    cy.window().should((win) => {
      const cached = JSON.parse(win.sessionStorage.getItem(cacheKey));

      expect(cached).to.deep.equal(mockVerifiedImages);
    });
  });

  // Test 30: Removal API failure.
  it("should preserve approved images and cached data when removal fails", () => {
    cy.intercept("DELETE", "/api/admin/images/approved/*", {
      statusCode: 500,
      body: {
        error: "Image removal failed.",
      },
    }).as("failedRemoval");

    mountAsAdmin();

    confirmApprovedRemoval(mockVerifiedImages[0].imageUrl);

    cy.wait("@failedRemoval").its("response.statusCode").should("eq", 500);

    cy.get('[role="alert"]')
      .should("be.visible")
      .and("have.text", "Image removal failed.");

    cy.get('img[alt="Enlarged gallery photograph"]').should("be.visible");

    cy.get('img[alt^="Verified"]').should("have.length", 3);

    cy.get(removeButton).should("be.visible").and("not.be.disabled");

    cy.window().should((win) => {
      const cached = JSON.parse(win.sessionStorage.getItem(cacheKey));

      expect(cached).to.deep.equal(mockVerifiedImages);
    });
  });

  // Test 31: Removal network failure.
  it("should preserve approved images when a removal network error occurs", () => {
    cy.intercept("DELETE", "/api/admin/images/approved/*", {
      forceNetworkError: true,
    }).as("removalNetworkFailure");

    mountAsAdmin();

    confirmApprovedRemoval(mockVerifiedImages[0].imageUrl);

    cy.wait("@removalNetworkFailure");

    cy.get('[role="alert"]')
      .should("be.visible")
      .and(($alert) => {
        expect($alert.text().trim()).not.to.equal("");
      });

    cy.get('img[alt="Enlarged gallery photograph"]').should("be.visible");

    cy.get('img[alt^="Verified"]').should("have.length", 3);

    cy.get(removeButton).should("be.visible").and("not.be.disabled");

    cy.window().should((win) => {
      const cached = JSON.parse(win.sessionStorage.getItem(cacheKey));

      expect(cached).to.deep.equal(mockVerifiedImages);
    });
  });
});
