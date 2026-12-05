/**
 * ============================================================
 * VerifiedGallery Component Tests – Saint Margaret's Bay Area Gallery
 * ------------------------------------------------------------
 * Component tests for the VerifiedGallery component.
 *
 * Test Coverage:
 *  - Rendering empty, single, and multiple images
 *  - Section header and grid layout
 *  - Image metadata and uploader usernames
 *  - Legacy image compatibility
 *  - Enlarged image previews
 *  - Lightbox dismissal
 *  - Administrator image removal controls
 *  - Removal confirmation and cancellation
 *  - Removal callbacks and error handling
 *  - Duplicate request prevention
 *  - Administrator permission changes
 *
 * @author Test Suite, Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

import React, { useState } from "react";
import VerifiedGallery from "../../src/Components/VerifiedGallery";
import "../../src/index.css";

describe("VerifiedGallery Component", () => {
  const galleryImages = [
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
      username: "ForestWalker",
    },
  ];

  const removeButton = '[data-cy="remove-approved-image"]';
  const cancelButton = '[data-cy="cancel-image-removal"]';
  const confirmButton = '[data-cy="confirm-image-removal"]';

  beforeEach(() => {
    // Simulate approved image responses.
    cy.intercept(
      "GET",
      "/api/gallery/approved/*",
      {
        statusCode: 200,
        headers: {
          "content-type": "image/png",
        },
        fixture: "moderation-preview.png,null",
      },
    ).as("getApprovedImage");
  });

  function openImage(index = 0) {
    cy.get('img[alt^="Verified"]')
      .eq(index)
      .should("be.visible")
      .click();
  }

  function openRemovalConfirmation() {
    cy.get(removeButton)
      .should("be.visible")
      .click();
  }

  // Test 1: Section header.
  it("should render section header", () => {
    cy.mount(<VerifiedGallery images={[]} />);

    cy.contains("h2", "Gallery Photos")
      .should("be.visible");
  });

  // Test 2: Empty gallery.
  it("should render with empty images array", () => {
    cy.mount(<VerifiedGallery images={[]} />);

    cy.contains("h2", "Gallery Photos")
      .should("be.visible");

    cy.get(".grid").should("exist");

    cy.get('img[alt^="Verified"]')
      .should("not.exist");
  });

  // Test 3: Single image using metadata.
  it("should render single image", () => {
    const images = [galleryImages[0]];

    cy.mount(<VerifiedGallery images={images} />);

    cy.get('img[alt^="Verified"]')
      .should("have.length", 1)
      .first()
      .should("have.attr", "src", images[0].imageUrl)
      .and(($img) => {
        expect($img[0].naturalWidth).to.be.greaterThan(0);
      });
  });

  // Test 4: Multiple images using metadata.
  it("should render multiple images in grid", () => {
    cy.mount(<VerifiedGallery images={galleryImages} />);

    cy.get('img[alt^="Verified"]')
      .should("have.length", 3);

    galleryImages.forEach((image, index) => {
      cy.get('img[alt^="Verified"]')
        .eq(index)
        .should("have.attr", "src", image.imageUrl);
    });
  });

  // Test 5: Non-administrators cannot access removal controls.
  it("should render images without removal controls for non-admins", () => {
    const onRemove = cy.stub().as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={[galleryImages[0]]}
        canRemove={false}
        onRemoveApproved={onRemove}
      />,
    );

    cy.get(removeButton).should("not.exist");

    openImage();

    cy.get(removeButton).should("not.exist");
    cy.get(confirmButton).should("not.exist");

    cy.get('[data-cy="image-uploader"]')
      .should("have.text", "WoodlandUser");

    cy.get("@onRemove").should("not.have.been.called");
  });

  // Test 6: Responsive grid layout.
  it("should have responsive grid layout classes", () => {
    cy.mount(
      <VerifiedGallery images={[galleryImages[0]]} />,
    );

    cy.get(".grid")
      .should("have.class", "grid")
      .should("have.class", "gap-6");
  });

  // Test 7: Actual uploader username.
  it("should display the actual uploader username", () => {
    cy.mount(
      <VerifiedGallery images={[galleryImages[0]]} />,
    );

    openImage();

    cy.get('[data-cy="image-uploader"]')
      .should("be.visible")
      .and("have.text", "WoodlandUser");
  });

  // Test 8: Missing uploader information.
  it("should display Unknown when uploader information is unavailable", () => {
    const images = [
      {
        imageUrl: "/api/gallery/approved/legacy-image.jpg",
        username: null,
      },
    ];

    cy.mount(<VerifiedGallery images={images} />);

    openImage();

    cy.get('[data-cy="image-uploader"]')
      .should("be.visible")
      .and("have.text", "Unknown");
  });

  // Test 9: Legacy URL compatibility.
  it("should support legacy image URL strings", () => {
    const images = [
      "/api/gallery/approved/legacy-image.jpg",
    ];

    cy.mount(<VerifiedGallery images={images} />);

    cy.get('img[alt^="Verified"]')
      .should("have.length", 1)
      .and("have.attr", "src", images[0]);

    openImage();

    cy.get('[data-cy="image-uploader"]')
      .should("be.visible")
      .and("have.text", "Unknown");
  });

  // Test 10: Correct username for each selected image.
  it("should display the correct username for each selected image", () => {
    cy.mount(<VerifiedGallery images={galleryImages} />);

    galleryImages.forEach((image, index) => {
      openImage(index);

      cy.get('[data-cy="image-uploader"]')
        .should("be.visible")
        .and("have.text", image.username);

      cy.get("body").type("{esc}");

      cy.get('[data-cy="image-uploader"]')
        .should("not.exist");
    });
  });

  // Test 11: Close button.
  it("should close the enlarged image using the close button", () => {
    cy.mount(
      <VerifiedGallery images={[galleryImages[0]]} />,
    );

    openImage();

    cy.get('[data-cy="image-uploader"]')
      .should("be.visible");

    cy.get('button[aria-label="Close enlarged image"]')
      .should("be.visible")
      .click();

    cy.get('[data-cy="image-uploader"]')
      .should("not.exist");

    cy.get('img[alt^="Verified"]')
      .should("be.visible");
  });

  // Test 12: Close using Escape.
  it("should close the enlarged image when Escape is pressed", () => {
    cy.mount(
      <VerifiedGallery images={[galleryImages[0]]} />,
    );

    openImage();

    cy.get('[data-cy="image-uploader"]')
      .should("be.visible");

    cy.get("body").type("{esc}");

    cy.get('[data-cy="image-uploader"]')
      .should("not.exist");

    cy.get('img[alt^="Verified"]')
      .should("be.visible");
  });

  // Test 13: Administrator removal button.
  it("should display the removal button for administrators", () => {
    const onRemove = cy.stub().as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    // Removal controls only appear inside the lightbox.
    cy.get(removeButton).should("not.exist");

    openImage();

    cy.get(removeButton)
      .should("be.visible")
      .and("have.text", "Remove Image")
      .and("not.be.disabled");
  });

  // Test 14: Confirmation prompt.
  it("should display a confirmation prompt before removal", () => {
    const onRemove = cy.stub().as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    openImage();
    openRemovalConfirmation();

    cy.contains("h3", "Remove this image?")
      .should("be.visible");

    cy.contains("This action cannot be undone.")
      .should("be.visible");

    cy.get(cancelButton).should("be.visible");
    cy.get(confirmButton).should("be.visible");

    cy.get("@onRemove").should("not.have.been.called");
  });

  // Test 15: Cancel removal.
  it("should preserve the image when removal is cancelled", () => {
    const onRemove = cy.stub().as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    openImage();
    openRemovalConfirmation();

    cy.get(cancelButton).click();

    cy.get(confirmButton).should("not.exist");
    cy.get(removeButton).should("be.visible");

    cy.get('img[alt="Enlarged gallery photograph"]')
      .should("be.visible")
      .and("have.attr", "src", galleryImages[0].imageUrl);

    cy.get('img[alt^="Verified"]')
      .should("have.length", 3);

    cy.get("@onRemove").should("not.have.been.called");
  });

  // Test 16: Escape cancels confirmation.
  it("should cancel confirmation without closing the lightbox when Escape is pressed", () => {
    const onRemove = cy.stub().as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    openImage();
    openRemovalConfirmation();

    cy.get("body").type("{esc}");

    cy.get(confirmButton).should("not.exist");
    cy.get(removeButton).should("be.visible");

    cy.get('img[alt="Enlarged gallery photograph"]')
      .should("be.visible");

    cy.get("@onRemove").should("not.have.been.called");

    // A second Escape closes the lightbox.
    cy.get("body").type("{esc}");

    cy.get('[role="dialog"]').should("not.exist");
  });

  // Test 17: Successful removal.
  it("should call the removal callback and close the lightbox after success", () => {
    const onRemove = cy.stub()
      .resolves()
      .as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    openImage();
    openRemovalConfirmation();

    cy.get(confirmButton).click();

    cy.get("@onRemove")
      .should("have.been.calledOnce")
      .and("have.been.calledWithExactly", galleryImages[0].imageUrl);

    cy.get('[role="dialog"]').should("not.exist");
  });

  // Test 18: Correct image passed to removal callback.
  it("should pass the selected image URL to the removal callback", () => {
    const onRemove = cy.stub()
      .resolves()
      .as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    // Select the third image rather than the first.
    openImage(2);

    cy.get('[data-cy="image-uploader"]')
      .should("have.text", "ForestWalker");

    openRemovalConfirmation();

    cy.get(confirmButton).click();

    cy.get("@onRemove")
      .should("have.been.calledOnce")
      .and("have.been.calledWithExactly", galleryImages[2].imageUrl);
  });

  // Test 19: Failed removal.
  it("should display an error and preserve the image when removal fails", () => {
    const onRemove = cy.stub()
      .rejects(new Error("Image removal failed."))
      .as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    openImage();
    openRemovalConfirmation();

    cy.get(confirmButton).click();

    cy.get('[role="alert"]')
      .should("be.visible")
      .and("have.text", "Image removal failed.");

    cy.get('img[alt="Enlarged gallery photograph"]')
      .should("be.visible");

    cy.get('img[alt^="Verified"]')
      .should("have.length", 3);

    cy.get(removeButton)
      .should("be.visible")
      .and("not.be.disabled");

    cy.get("@onRemove").should("have.been.calledOnce");
  });

  // Test 20: Prevent duplicate removal requests.
  it("should disable removal and dismissal controls while processing", () => {
    let resolveRemoval;

    const pendingRemoval = new Promise((resolve) => {
      resolveRemoval = resolve;
    });

    const onRemove = cy.stub()
      .returns(pendingRemoval)
      .as("onRemove");

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    openImage();
    openRemovalConfirmation();

    cy.get(confirmButton).click();

    cy.get(confirmButton)
      .should("be.disabled")
      .and("have.text", "Removing...");

    cy.get(cancelButton).should("be.disabled");

    cy.get('button[aria-label="Close enlarged image"]')
      .should("be.disabled");

    // Escape should not close an in-progress removal.
    cy.get("body").type("{esc}");

    cy.get('[role="dialog"]').should("be.visible");

    cy.get("@onRemove").should("have.been.calledOnce");

    // Complete the pending removal.
    cy.then(() => {
      resolveRemoval();
    });

    cy.get('[role="dialog"]').should("not.exist");

    cy.get("@onRemove").should("have.been.calledOnce");
  });

  // Test 21: Retry after failed removal.
  it("should allow administrators to retry after a failed removal", () => {
    const onRemove = cy.stub().as("onRemove");

    onRemove.onFirstCall()
      .rejects(new Error("Temporary server error."));

    onRemove.onSecondCall()
      .resolves();

    cy.mount(
      <VerifiedGallery
        images={galleryImages}
        canRemove={true}
        onRemoveApproved={onRemove}
      />,
    );

    openImage();
    openRemovalConfirmation();

    cy.get(confirmButton).click();

    cy.get('[role="alert"]')
      .should("have.text", "Temporary server error.");

    openRemovalConfirmation();

    cy.get('[role="alert"]').should("not.exist");

    cy.get(confirmButton).click();

    cy.get('[role="dialog"]').should("not.exist");

    cy.get("@onRemove").should("have.been.calledTwice");
  });

  // Test 22: Administrator permission loss.
  it("should hide removal controls when administrator permissions are lost", () => {
    const onRemove = cy.stub().as("onRemove");

    let updatePermission;

    function PermissionWrapper() {
      const [canRemove, setCanRemove] = useState(true);

      updatePermission = setCanRemove;

      return (
        <VerifiedGallery
          images={galleryImages}
          canRemove={canRemove}
          onRemoveApproved={onRemove}
        />
      );
    }

    cy.mount(<PermissionWrapper />);

    openImage();
    openRemovalConfirmation();

    cy.get(confirmButton).should("be.visible");

    // Simulate the parent component revoking admin permissions.
    cy.then(() => {
      updatePermission(false);
    });

    cy.get(confirmButton).should("not.exist");
    cy.get(cancelButton).should("not.exist");
    cy.get(removeButton).should("not.exist");

    cy.get('img[alt="Enlarged gallery photograph"]')
      .should("be.visible");

    cy.get("@onRemove").should("not.have.been.called");
  });
});