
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
 *
 * @author Test Suite, Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

import React from "react";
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

  // Test 3: Single image using the new metadata format.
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

  // Test 4: Multiple images using the new metadata format.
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

  // Test 5: Approved images should not have remove buttons.
  it("should render images without remove buttons", () => {
    cy.mount(
      <VerifiedGallery images={[galleryImages[0]]} />,
    );

    cy.get('button[aria-label="Remove image"]')
      .should("not.exist");

    cy.get('img[alt^="Verified"]')
      .should("be.visible");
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

  // Test 9: Backwards compatibility with legacy URL arrays.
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

  // Test 11: Close the lightbox using its close button.
  it("should close the enlarged image using the close button", () => {
    cy.mount(
      <VerifiedGallery images={[galleryImages[0]]} />,
    );

    openImage();

    cy.get('[data-cy="image-uploader"]')
      .should("be.visible");

    cy.get('button[aria-label*="close" i]')
      .should("be.visible")
      .click();

    cy.get('[data-cy="image-uploader"]')
      .should("not.exist");

    cy.get('img[alt^="Verified"]')
      .should("be.visible");
  });

  // Test 12: Close the lightbox using Escape.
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
});
