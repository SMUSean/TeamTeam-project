
/**
 * ============================================================
 * Gallery Page E2E Tests – Saint Margaret's Bay Area Gallery
 * ------------------------------------------------------------
 * End-to-end tests for the Gallery page functionality.
 *
 * Test Coverage:
 *  - Page loading and initial state
 *  - Approved image retrieval from the backend
 *  - Gallery image display
 *  - Enlarged image previews
 *  - Uploader metadata
 *  - Lightbox dismissal
 *  - Authentication and upload restrictions
 *  - Authenticated image submission
 *
 * Approved image retrieval uses the real backend.
 * Upload requests are simulated to avoid modifying the database.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

describe("Gallery Page", () => {
  function createTestToken(userType = "user", expired = false) {
    const now = Math.floor(Date.now() / 1000);

    const header = {
      alg: "HS256",
      typ: "JWT",
    };

    const payload = {
      userType,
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

  function visitGallery(userType = null, expired = false) {
    cy.visit("/gallery", {
      onBeforeLoad(win) {
        win.sessionStorage.clear();

        if (userType) {
          win.sessionStorage.setItem(
            "token",
            createTestToken(userType, expired),
          );
        }
      },
    });
  }

  function openImage(index = 0) {
    cy.get('button[aria-label^="Enlarge gallery image"]')
      .eq(index)
      .should("be.visible")
      .click();
  }

  function selectImage() {
    cy.get('input[type="file"]').selectFile(
      "cypress/fixtures/moderation-preview.png",
    );
  }

  beforeEach(() => {
    // Monitor real approved gallery requests.
    cy.intercept("GET", "/api/gallery/approved")
      .as("getApprovedImages");

    // Simulate uploads to avoid modifying the shared database.
    cy.intercept("POST", "/api/gallery/uploads", {
      statusCode: 200,
      body: {
        message: "Images submitted successfully.",
      },
    }).as("uploadImages");
  });

  // ============================================================
  // PAGE LOADING AND INITIAL STATE
  // ============================================================

  // Test 1: Gallery page loading.
  it("should load the gallery page successfully", () => {
    visitGallery();

    cy.location("pathname")
      .should("eq", "/gallery");

    cy.contains("h2", "Gallery Photos")
      .should("be.visible");
  });

  // ============================================================
  // VERIFIED GALLERY DISPLAY
  // ============================================================

  // Test 2: Approved image API response.
  it("should retrieve approved images from the backend", () => {
    visitGallery();

    cy.wait("@getApprovedImages").then((interception) => {
      expect(interception.response.statusCode)
        .to.equal(200);

      const images = interception.response.body.images;

      expect(images).to.be.an("array");

      images.forEach((image) => {
        expect(image).to.be.an("object");

        expect(image.imageUrl)
          .to.be.a("string")
          .and.not.be.empty;

        expect(image.imageUrl)
          .to.match(/^\/api\/gallery\/approved\//);

        expect(image).to.have.property("username");

        expect(
          image.username === null ||
          typeof image.username === "string",
        ).to.equal(true);
      });
    });
  });

  // Test 3: Display approved images.
  it("should display approved images from the backend", () => {
    visitGallery();

    cy.wait("@getApprovedImages");

    cy.get('img[alt^="Verified"]')
      .should("have.length.at.least", 1)
      .first()
      .should("be.visible");
  });

  // Test 4: Verify that approved images load successfully.
  it("should load approved images successfully", () => {
    visitGallery();

    cy.wait("@getApprovedImages");

    cy.get('img[alt^="Verified"]')
      .should("have.length.at.least", 1)
      .each(($img) => {
        cy.wrap($img)
          .should("have.attr", "src")
          .and("not.be.empty");

        cy.wrap($img).should(($image) => {
          expect($image[0].naturalWidth)
            .to.be.greaterThan(0);
        });
      });
  });

  // ============================================================
  // IMAGE LIGHTBOX
  // ============================================================

  // Test 5: Enlarged image preview.
  it("should enlarge an image when clicked", () => {
    visitGallery();

    openImage();

    cy.get('[role="dialog"]')
      .should("be.visible");

    cy.get('[role="dialog"]')
      .find('img[alt="Enlarged gallery photograph"]')
      .should("be.visible")
      .and(($img) => {
        expect($img[0].naturalWidth)
          .to.be.greaterThan(0);
      });
  });

  // Test 6: Verify uploader information against backend data.
  it("should display uploader information in the lightbox", () => {
    visitGallery();

    cy.wait("@getApprovedImages").then((interception) => {
      const images = interception.response.body.images;

      expect(images.length).to.be.greaterThan(0);

      cy.get('img[alt^="Verified"]')
        .first()
        .invoke("attr", "src")
        .then((src) => {
          const image = images.find(
            (item) => item.imageUrl === src,
          );

          expect(image).to.exist;

          openImage();

          cy.get('[role="dialog"]').within(() => {
            cy.contains("Uploaded by")
              .should("be.visible");

            cy.get('[data-cy="image-uploader"]')
              .should("be.visible")
              .and("have.text", image.username || "Unknown");
          });
        });
    });
  });

  // Test 7: Close button.
  it("should close the lightbox when the close button is clicked", () => {
    visitGallery();

    openImage();

    cy.get('[role="dialog"]')
      .should("be.visible");

    cy.get('button[aria-label="Close enlarged image"]')
      .click();

    cy.get('[role="dialog"]')
      .should("not.exist");
  });

  // Test 8: Backdrop dismissal.
  it("should close the lightbox when clicking outside the image", () => {
    visitGallery();

    openImage();

    cy.get('[role="dialog"]')
      .should("be.visible");

    cy.get('[role="presentation"]')
      .last()
      .click("topLeft");

    cy.get('[role="dialog"]')
      .should("not.exist");
  });

  // Test 9: Escape key dismissal.
  it("should close the lightbox when Escape is pressed", () => {
    visitGallery();

    openImage();

    cy.get('[role="dialog"]')
      .should("be.visible");

    cy.get("body").type("{esc}");

    cy.get('[role="dialog"]')
      .should("not.exist");
  });

  // Test 10: Correct enlarged image.
  it("should enlarge the correct gallery image", () => {
    visitGallery();

    cy.get('img[alt^="Verified"]')
      .first()
      .invoke("attr", "src")
      .then((originalSrc) => {
        openImage();

        cy.get('[role="dialog"]')
          .find('img[alt="Enlarged gallery photograph"]')
          .should("have.attr", "src", originalSrc);
      });
  });

  // ============================================================
  // AUTHENTICATION AND UPLOAD ACCESS
  // ============================================================

  // Test 11: Public gallery access without authentication.
  it("should allow unauthenticated users to view approved images", () => {
    visitGallery();

    cy.get('img[alt^="Verified"]')
      .should("have.length.at.least", 1);

    openImage();

    cy.get('[role="dialog"]')
      .should("be.visible");

    cy.get('[data-cy="image-uploader"]')
      .should("be.visible");
  });

  // Test 12: Restrict unauthenticated uploads.
  it("should prevent unauthenticated users from uploading images", () => {
    visitGallery();

    cy.get('[data-cy="upload-login-required"]')
      .should("be.visible");

    cy.get('input[type="file"]')
      .should("not.exist");

    cy.get("#submit-button")
      .should("not.exist");

    cy.get("@uploadImages.all")
      .should("have.length", 0);
  });

  // Test 13: Regular user upload access.
  it("should allow authenticated regular users to select images", () => {
    visitGallery("user");

    cy.get('[data-cy="authenticated-upload"]')
      .should("be.visible")
      .and("contain.text", "CypressTestUser");

    cy.get('input[type="file"]')
      .should("be.visible");

    selectImage();

    cy.get('img[alt^="Uploaded"]')
      .should("have.length", 1);

    cy.get("#submit-button")
      .should("be.visible");
  });

  // Test 14: Administrator upload access.
  it("should allow administrators to select images", () => {
    visitGallery("admin");

    cy.get('[data-cy="authenticated-upload"]')
      .should("be.visible");

    selectImage();

    cy.get('img[alt^="Uploaded"]')
      .should("have.length", 1);

    cy.get("#submit-button")
      .should("be.visible");
  });

  // Test 15: Expired authentication.
  it("should prevent uploads when authentication has expired", () => {
    visitGallery("user", true);

    cy.get('[data-cy="upload-login-required"]')
      .should("be.visible");

    cy.get('input[type="file"]')
      .should("not.exist");

    cy.get("#submit-button")
      .should("not.exist");
  });

  // Test 16: Authentication loss.
  it("should remove upload access when authentication is lost", () => {
    visitGallery("user");

    selectImage();

    cy.get('img[alt^="Uploaded"]')
      .should("have.length", 1);

    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
      win.dispatchEvent(new win.Event("authChanged"));
    });

    cy.get('[data-cy="upload-login-required"]')
      .should("be.visible");

    cy.get('input[type="file"]')
      .should("not.exist");

    cy.get('img[alt^="Uploaded"]')
      .should("not.exist");

    cy.get('[data-cy="signed-in-user"]')
      .should("not.exist");

    // Public gallery access should remain available.
    cy.get('img[alt^="Verified"]')
      .should("have.length.at.least", 1);
  });

  // ============================================================
  // AUTHENTICATED IMAGE SUBMISSION
  // ============================================================

  // Test 17: Successful authenticated submission.
  it("should submit images with the authenticated user's token", () => {
    visitGallery("user");

    cy.window().then((win) => {
      cy.stub(win, "alert").as("alertStub");
    });

    selectImage();

    cy.get("#submit-button").click();

    cy.window().then((win) => {
      const token = win.sessionStorage.getItem("token");

      cy.wait("@uploadImages").then((interception) => {
        expect(interception.response.statusCode)
          .to.equal(200);

        expect(interception.request.headers.authorization)
          .to.equal(`Bearer ${token}`);

        expect(interception.request.headers["content-type"])
          .to.include("multipart/form-data");
      });
    });

    cy.get("@alertStub").should(
      "have.been.calledWith",
      "Images submitted successfully.",
    );

    cy.get('img[alt^="Uploaded"]')
      .should("not.exist");

    cy.contains("No images uploaded yet.")
      .should("be.visible");

    cy.contains("Total size: 0.00 MB")
      .should("be.visible");
  });

  // Test 18: Pending images should not appear in the public gallery.
  it("should not display newly submitted images in the approved gallery", () => {
    visitGallery("user");

    cy.wait("@getApprovedImages");

    cy.get('img[alt^="Verified"]')
      .should("have.length.at.least", 1)
      .then(($images) => {
        const originalSources = Array.from(
          $images,
          (image) => image.getAttribute("src"),
        );

        selectImage();

        cy.get("#submit-button").click();

        cy.wait("@uploadImages");

        cy.get('img[alt^="Uploaded"]')
          .should("not.exist");

        cy.get('img[alt^="Verified"]').should(($updatedImages) => {
          const updatedSources = Array.from(
            $updatedImages,
            (image) => image.getAttribute("src"),
          );

          expect(updatedSources)
            .to.deep.equal(originalSources);
        });
      });
  });

  // Test 19: Failed authenticated submission.
  it("should preserve selected images when an upload is rejected by the backend", () => {
    cy.intercept("POST", "/api/gallery/uploads", {
      statusCode: 401,
      body: {
        error: "Invalid or expired session.",
      },
    }).as("unauthorizedUpload");

    visitGallery("user");

    cy.window().then((win) => {
      cy.stub(win, "alert").as("alertStub");
    });

    selectImage();

    cy.get("#submit-button").click();

    cy.wait("@unauthorizedUpload")
      .its("response.statusCode")
      .should("eq", 401);

    cy.get("@alertStub")
      .should("have.been.called");

    cy.get('img[alt^="Uploaded"]')
      .should("have.length", 1);

    cy.get("#submit-button")
      .should("be.visible");
  });
});
