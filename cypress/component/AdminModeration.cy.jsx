/**
 * @file AdminModeration.cy.jsx
 * @description Cypress component tests for the AdminModeration page,
 * including image retrieval, approval, rejection, previews,
 * loading states, error handling, and refresh functionality.
 * @author Lee Jonah
 */

import React from "react";
import AdminModeration from "../../src/pages/AdminModeration";
import "../../src/index.css";

const pendingImages = [
  {
    id: 1,
    filename: "fern.png",
    username: "WoodlandUser",
    uploadDate: "2026-12-01T12:00:00",
    imageUrl: "/api/admin/images/1/preview",
  },
  {
    id: 2,
    filename: "heron.jpg",
    username: "NatureLover",
    uploadDate: "2026-12-02T12:00:00",
    imageUrl: "/api/admin/images/2/preview",
  },
  {
    id: 3,
    filename: "lake.jpg",
    username: "ForestWalker",
    uploadDate: "2026-12-03T12:00:00",
    imageUrl: "/api/admin/images/3/preview",
  },
];

describe("Admin Moderation Component", () => {
  let images;

  beforeEach(() => {
    // Reset simulated backend data before each test.
    images = pendingImages.map((image) => ({ ...image }));

    // The component requires a token when making API requests.
    cy.window().then((win) => {
      win.sessionStorage.setItem("token", "component-test-token");
    });

    // Simulate retrieval of pending images.
    cy.intercept("GET", "/api/admin/images/pending", (req) => {
      req.reply({
        statusCode: 200,
        body: {
          images,
          unavailableCount: 0,
        },
      });
    }).as("getPendingImages");

    // Simulate authenticated image previews.
    cy.intercept("GET", /\/api\/admin\/images\/\d+\/preview$/, {
      statusCode: 200,
      headers: {
        "content-type": "image/png",
      },
      fixture: "moderation-preview.png,null",
    }).as("getImagePreview");

    // Simulate successful image approval.
    cy.intercept("POST", /\/api\/admin\/images\/\d+\/approve$/, (req) => {
      const id = Number(req.url.split("/").at(-2));

      images = images.filter((image) => image.id !== id);

      req.reply({
        statusCode: 200,
        body: {
          message: "Image approved successfully.",
        },
      });
    }).as("approveImage");

    // Simulate successful image rejection.
    cy.intercept("POST", /\/api\/admin\/images\/\d+\/reject$/, (req) => {
      const id = Number(req.url.split("/").at(-2));

      images = images.filter((image) => image.id !== id);

      req.reply({
        statusCode: 200,
        body: {
          message: "Image rejected successfully.",
        },
      });
    }).as("rejectImage");
  });

  afterEach(() => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
    });
  });

  // Mount the component and wait for its initial API request.
  function mountModeration() {
    cy.mount(<AdminModeration />);
    cy.wait("@getPendingImages");
  }

  // Test 1: Initial image retrieval.
  it("displays all pending images initially", () => {
    mountModeration();

    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);

    cy.contains("h2", "Pending Images (3)").should("be.visible");
  });

  // Test 2: Successful approval.
  it("removes an approved image", () => {
    mountModeration();

    cy.get('[data-cy="pending-image-card"]')
      .first()
      .within(() => {
        cy.get('[data-cy="approve-image"]').click();
      });

    cy.wait("@approveImage").its("response.statusCode").should("eq", 200);

    cy.get('[data-cy="pending-image-card"]').should("have.length", 2);

    cy.contains("h2", "Pending Images (2)").should("be.visible");

    cy.get('[role="status"]').should(
      "contain.text",
      "Image approved successfully.",
    );
  });

  // Test 3: Rejection confirmation dialog.
  it("opens the rejection confirmation dialog", () => {
    mountModeration();

    cy.get('[data-cy="reject-image"]').first().click();

    cy.get('[role="dialog"]').should("be.visible");

    cy.contains("h2", "Reject Image").should("be.visible");
  });

  // Test 4: Cancel rejection.
  it("preserves the image when rejection is cancelled", () => {
    mountModeration();

    cy.get('[data-cy="reject-image"]').first().click();

    cy.get('[data-cy="cancel-rejection"]').click();

    cy.get('[role="dialog"]').should("not.exist");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);

    cy.get("@rejectImage.all").should("have.length", 0);
  });

  // Test 5: Successful rejection.
  it("removes an image when rejection is confirmed", () => {
    mountModeration();

    cy.get('[data-cy="reject-image"]').first().click();

    cy.get('[data-cy="confirm-rejection"]').click();

    cy.wait("@rejectImage").its("response.statusCode").should("eq", 200);

    cy.get('[role="dialog"]').should("not.exist");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 2);

    cy.contains("h2", "Pending Images (2)").should("be.visible");

    cy.get('[role="status"]').should(
      "contain.text",
      "Image rejected successfully.",
    );
  });

  // Test 6: Enlarged image preview.
  it("opens an enlarged image preview", () => {
    mountModeration();

    cy.get('[data-cy="pending-image-card"]')
      .first()
      .find('button[aria-label^="Preview image"]')
      .click();

    cy.get('[role="dialog"][aria-label="Image preview"]')
      .should("be.visible")
      .find("img")
      .should("be.visible")
      .and(($img) => {
        expect($img[0].naturalWidth).to.be.greaterThan(0);
      });
  });

  // Test 7: Close preview using Escape.
  it("closes the image preview when Escape is pressed", () => {
    mountModeration();

    cy.get('[data-cy="pending-image-card"]')
      .first()
      .find('button[aria-label^="Preview image"]')
      .click();

    cy.get('[role="dialog"]').should("be.visible");

    cy.get("body").type("{esc}");

    cy.get('[role="dialog"]').should("not.exist");
  });

  // Test 8: Empty state after reviewing all images.
  it("displays an empty state when all images are reviewed", () => {
    mountModeration();

    for (let remaining = 3; remaining > 0; remaining--) {
      cy.get('[data-cy="approve-image"]').first().click();

      cy.wait("@approveImage");

      cy.get('[data-cy="pending-image-card"]').should(
        "have.length",
        remaining - 1,
      );
    }

    cy.contains("h2", "Pending Images (0)").should("be.visible");

    cy.contains("No pending images").should("be.visible");
  });

  // Test 9: Actual uploader information.
  it("displays the username associated with each image", () => {
    mountModeration();

    cy.get('[data-cy="pending-image-card"]')
      .should("have.length", 3)
      .each(($card, index) => {
        cy.wrap($card).should("contain.text", pendingImages[index].username);
      });
  });

  // Test 10: Authentication header.
  it("includes the authentication token in API requests", () => {
    cy.mount(<AdminModeration />);

    cy.wait("@getPendingImages")
      .its("request.headers.authorization")
      .should("eq", "Bearer component-test-token");

    cy.wait("@getImagePreview")
      .its("request.headers.authorization")
      .should("eq", "Bearer component-test-token");
  });

  // Test 11: Loading state.
  it("displays a loading message while retrieving images", () => {
    cy.intercept("GET", "/api/admin/images/pending", {
      statusCode: 200,
      delay: 1500,
      body: {
        images: pendingImages,
        unavailableCount: 0,
      },
    }).as("delayedPendingImages");

    cy.mount(<AdminModeration />);

    cy.contains("Loading pending images...").should("be.visible");

    cy.wait("@delayedPendingImages");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);

    cy.contains("Loading pending images...").should("not.exist");
  });

  // Test 12: Retrieval failure.
  it("displays an error when pending images cannot be retrieved", () => {
    cy.intercept("GET", "/api/admin/images/pending", {
      statusCode: 500,
      body: {
        error: "Could not retrieve pending images.",
      },
    }).as("failedPendingImages");

    cy.mount(<AdminModeration />);

    cy.wait("@failedPendingImages");

    cy.get('[role="alert"]').should(
      "contain.text",
      "Could not retrieve pending images.",
    );

    cy.contains("Loading pending images...").should("not.exist");

    cy.get('[data-cy="refresh-pending-images"]').should("be.enabled");
  });

  // Test 13: Refresh and recovery.
  it("recovers when pending images are refreshed after an error", () => {
    cy.intercept("GET", "/api/admin/images/pending", {
      statusCode: 500,
      body: {
        error: "Could not retrieve pending images.",
      },
    }).as("failedPendingImages");

    cy.mount(<AdminModeration />);

    cy.wait("@failedPendingImages");

    cy.get('[role="alert"]').should("be.visible");

    cy.intercept("GET", "/api/admin/images/pending", {
      statusCode: 200,
      body: {
        images: pendingImages,
        unavailableCount: 0,
      },
    }).as("recoveredPendingImages");

    cy.get('[data-cy="refresh-pending-images"]').click();

    cy.wait("@recoveredPendingImages");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);

    cy.get('[role="alert"]').should("not.exist");
  });

  // Test 14: Failed approval.
  it("preserves an image when its approval request fails", () => {
    cy.intercept("POST", /\/api\/admin\/images\/\d+\/approve$/, {
      statusCode: 409,
      body: {
        error: "Image is no longer pending or is unavailable on this server.",
      },
    }).as("failedApproval");

    mountModeration();

    cy.get('[data-cy="approve-image"]').first().click();

    cy.wait("@failedApproval");

    cy.get('[role="alert"]').should(
      "contain.text",
      "Image is no longer pending or is unavailable on this server.",
    );

    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);

    cy.get('[data-cy="approve-image"]').first().should("be.enabled");
  });
});
