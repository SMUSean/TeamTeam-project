/**
 * @file AdminModeration.cy.jsx
 * @description Cypress component tests for the AdminModeration page, verifying image moderation functionalities such as approval, rejection, and image preview.
 * @author Lee Jonah
 */
import React from "react";
import AdminModeration from "../../src/pages/AdminModeration";
import "../../src/index.css";

describe("Admin Moderation Component", () => {
  beforeEach(() => {
    cy.mount(<AdminModeration />);
  });

  it("displays all pending images initially", () => {
    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);

    cy.contains("h2", "Pending Images (3)").should("be.visible");
  });

  it("removes an approved image", () => {
    cy.get('[data-cy="pending-image-card"]')
      .first()
      .within(() => {
        cy.get('[data-cy="approve-image"]').click();
      });

    cy.get('[data-cy="pending-image-card"]').should("have.length", 2);

    cy.contains("h2", "Pending Images (2)").should("be.visible");

    cy.get('[role="status"]').should(
      "contain.text",
      "Image approved successfully.",
    );
  });

  it("opens the rejection confirmation dialog", () => {
    cy.get('[data-cy="reject-image"]').first().click();

    cy.get('[role="dialog"]').should("be.visible");

    cy.contains("h2", "Reject Image").should("be.visible");
  });

  it("preserves the image when rejection is cancelled", () => {
    cy.get('[data-cy="reject-image"]').first().click();

    cy.get('[data-cy="cancel-rejection"]').click();

    cy.get('[role="dialog"]').should("not.exist");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 3);
  });

  it("removes an image when rejection is confirmed", () => {
    cy.get('[data-cy="reject-image"]').first().click();

    cy.get('[data-cy="confirm-rejection"]').click();

    cy.get('[role="dialog"]').should("not.exist");

    cy.get('[data-cy="pending-image-card"]').should("have.length", 2);

    cy.contains("h2", "Pending Images (2)").should("be.visible");

    cy.get('[role="status"]').should(
      "contain.text",
      "Image rejected successfully.",
    );
  });

  it("opens an enlarged image preview", () => {
    cy.get('[data-cy="pending-image-card"]')
      .first()
      .find('button[aria-label^="Preview image"]')
      .click();

    cy.get('[role="dialog"][aria-label="Image preview"]')
      .should("be.visible")
      .find("img")
      .should("be.visible");
  });

  it("closes the image preview when Escape is pressed", () => {
    cy.get('[data-cy="pending-image-card"]')
      .first()
      .find('button[aria-label^="Preview image"]')
      .click();

    cy.get('[role="dialog"]').should("be.visible");

    cy.get("body").type("{esc}");

    cy.get('[role="dialog"]').should("not.exist");
  });

  it("displays an empty state when all images are reviewed", () => {
    for (let i = 0; i < 3; i++) {
      cy.get('[data-cy="approve-image"]').first().click();
    }

    cy.get('[data-cy="pending-image-card"]').should("not.exist");

    cy.contains("h2", "Pending Images (0)").should("be.visible");

    cy.contains("No pending images").should("be.visible");
  });
});
