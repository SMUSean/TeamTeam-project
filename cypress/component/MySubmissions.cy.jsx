/**
 * ============================================================
 * My Submissions Component Tests
 * ------------------------------------------------------------
 * Tests submission history, status counts, protected previews,
 * loading states, error handling and refresh functionality.
 *
 * API responses are mocked using Cypress intercepts.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

import React from "react";
import MySubmissions from "../../src/pages/MySubmissions.jsx";
import "../../src/index.css";

const endpoint = "/api/gallery/my-submissions";

const initialSubmissions = [
  {
    id: 4,
    filename: "fern.png",
    status: "pending",
    uploadDate: "2026-12-04T12:00:00",
    imageUrl: `${endpoint}/4/preview`,
  },
  {
    id: 3,
    filename: "heron.png",
    status: "approved",
    uploadDate: "2026-12-03T12:00:00",
    imageUrl: `${endpoint}/3/preview`,
  },
  {
    id: 2,
    filename: "lake.png",
    status: "rejected",
    uploadDate: "2026-12-02T12:00:00",
    imageUrl: null,
  },
  {
    id: 1,
    filename: "forest.png",
    status: "removed",
    uploadDate: "2026-12-01T12:00:00",
    imageUrl: null,
  },
];

describe("My Submissions Component", () => {
  let submissions;

  // ============================================================
  // SETUP
  // ============================================================

  beforeEach(() => {
    submissions = initialSubmissions.map((submission) => ({ ...submission }));

    cy.window().then((win) => {
      win.sessionStorage.setItem("token", "component-test-token");
    });

    // Simulate submission history retrieval.
    cy.intercept("GET", endpoint, (req) => {
      req.reply({
        statusCode: 200,
        body: {
          submissions,
        },
      });
    }).as("getSubmissions");

    // Simulate authenticated image previews.
    cy.intercept("GET", /\/api\/gallery\/my-submissions\/\d+\/preview$/, {
      statusCode: 200,
      headers: {
        "content-type": "image/png",
      },
      fixture: "moderation-preview.png,null",
    }).as("getPreview");
  });

  afterEach(() => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
    });
  });

  // ============================================================
  // HELPERS
  // ============================================================

  function mountSubmissions() {
    cy.mount(<MySubmissions />);

    cy.wait("@getSubmissions");

    cy.get('[data-cy="refresh-submissions"]').should("be.enabled");
  }

  function getCard(id) {
    return cy.get(`[data-cy="submission-card"][data-submission-id="${id}"]`);
  }

  function verifyCount(status, count) {
    cy.get(`[data-cy="submission-count-${status}"]`)
      .find("p")
      .last()
      .should("have.text", String(count));
  }

  function openPreview(id) {
    getCard(id).find('[data-cy="submission-preview"]').click();

    cy.get('[role="dialog"][aria-label="Submission image preview"]').should(
      "be.visible",
    );
  }

  // ============================================================
  // SUBMISSION HISTORY
  // ============================================================

  // Test 1: Initial submission retrieval.
  it("displays all submissions in the order returned by the backend", () => {
    mountSubmissions();

    cy.contains("h1", "My Submissions").should("be.visible");

    cy.contains("h2", "Submission History").should("be.visible");

    cy.get('[data-cy="submission-card"]')
      .should("have.length", 4)
      .each(($card, index) => {
        cy.wrap($card).should(
          "contain.text",
          `Submission #${initialSubmissions[index].id}`,
        );
      });
  });

  // Test 2: Submission summary counts.
  it("displays the correct submission counts", () => {
    mountSubmissions();

    verifyCount("total", 4);
    verifyCount("pending", 1);
    verifyCount("approved", 1);
    verifyCount("rejected", 1);
    verifyCount("removed", 1);
  });

  // Test 3: Moderation status labels.
  it("displays the correct moderation status for each submission", () => {
    mountSubmissions();

    const expectedStatuses = [
      { id: 4, status: "Pending" },
      { id: 3, status: "Approved" },
      { id: 2, status: "Rejected" },
      { id: 1, status: "Removed" },
    ];

    expectedStatuses.forEach(({ id, status }) => {
      getCard(id)
        .find('[data-cy="submission-status"]')
        .should("have.text", status);
    });
  });

  // Test 4: Submission dates.
  it("displays the upload date for each submission", () => {
    mountSubmissions();

    initialSubmissions.forEach((submission) => {
      cy.window().then((win) => {
        const expectedDate = new win.Date(
          submission.uploadDate,
        ).toLocaleDateString();

        getCard(submission.id).should(
          "contain.text",
          `Submitted: ${expectedDate}`,
        );
      });
    });
  });

  // ============================================================
  // IMAGE PREVIEWS
  // ============================================================

  // Test 5: Available image previews.
  it("displays image previews for pending and approved submissions", () => {
    mountSubmissions();

    cy.get('[data-cy="submission-preview"]').should("have.length", 2);

    [4, 3].forEach((id) => {
      getCard(id)
        .find('[data-cy="submission-preview"] img')
        .should("be.visible")
        .and(($img) => {
          expect($img[0].naturalWidth).to.be.greaterThan(0);
        });

      getCard(id)
        .find("img")
        .should("have.attr", "src")
        .and("match", /^blob:/);
    });
  });

  // Test 6: Rejected and removed submissions.
  it("displays unavailable messages for rejected and removed images", () => {
    mountSubmissions();

    getCard(2)
      .find('[data-cy="submission-unavailable"]')
      .should("contain.text", "This submission was rejected.");

    getCard(1)
      .find('[data-cy="submission-unavailable"]')
      .should("contain.text", "This image was removed from the gallery.");

    [2, 1].forEach((id) => {
      getCard(id).find('[data-cy="submission-preview"]').should("not.exist");
    });

    cy.get("@getPreview.all").should("have.length", 2);
  });

  // Test 7: Enlarged image preview.
  it("opens an enlarged image preview with the correct submission details", () => {
    mountSubmissions();

    openPreview(4);

    cy.get('[role="dialog"]').within(() => {
      cy.get("img")
        .should("be.visible")
        .and("have.attr", "alt", "Submission 4");

      cy.get("img").should(($img) => {
        expect($img[0].naturalWidth).to.be.greaterThan(0);
      });

      cy.contains("Submission #4").should("be.visible");

      cy.contains("Pending").should("be.visible");
    });
  });

  // Test 8: Close preview with the close button.
  it("closes the enlarged image using the close button", () => {
    mountSubmissions();

    openPreview(4);

    cy.get('button[aria-label="Close image preview"]').click();

    cy.get('[role="dialog"]').should("not.exist");
  });

  // Test 9: Close preview with Escape.
  it("closes the enlarged image when Escape is pressed", () => {
    mountSubmissions();

    openPreview(4);

    cy.get("body").type("{esc}");

    cy.get('[role="dialog"]').should("not.exist");
  });

  // Test 10: Failed preview retrieval.
  it("preserves the submission when its image preview cannot be retrieved", () => {
    cy.intercept("GET", `${endpoint}/4/preview`, {
      statusCode: 404,
      body: {
        error: "Image unavailable.",
      },
    }).as("failedPreview");

    mountSubmissions();

    cy.wait("@failedPreview");

    cy.get('[data-cy="submission-card"]').should("have.length", 4);

    getCard(4)
      .find('[data-cy="submission-unavailable"]')
      .should("contain.text", "Image preview unavailable.");

    getCard(4)
      .find('[data-cy="submission-status"]')
      .should("have.text", "Pending");

    getCard(4).find('[data-cy="submission-preview"]').should("not.exist");

    getCard(3).find('[data-cy="submission-preview"]').should("be.visible");

    verifyCount("total", 4);
    verifyCount("pending", 1);

    cy.get('[role="alert"]').should("not.exist");
  });

  // ============================================================
  // AUTHENTICATION
  // ============================================================

  // Test 11: Authentication headers.
  it("includes the authentication token in history and preview requests", () => {
    cy.mount(<MySubmissions />);

    cy.wait("@getSubmissions")
      .its("request.headers.authorization")
      .should("eq", "Bearer component-test-token");

    cy.wait("@getPreview")
      .its("request.headers.authorization")
      .should("eq", "Bearer component-test-token");

    cy.wait("@getPreview")
      .its("request.headers.authorization")
      .should("eq", "Bearer component-test-token");
  });

  // Test 12: Missing authentication token.
  it("displays an authentication error when no token is available", () => {
    cy.window().then((win) => {
      win.sessionStorage.removeItem("token");
    });

    cy.mount(<MySubmissions />);

    cy.get('[role="alert"]').should("contain.text", "Authentication required.");

    cy.contains("Unable to display submissions").should("be.visible");

    cy.get("@getSubmissions.all").should("have.length", 0);

    cy.get("@getPreview.all").should("have.length", 0);
  });

  // ============================================================
  // LOADING, EMPTY AND ERROR STATES
  // ============================================================

  // Test 13: Loading state.
  it("displays a loading message and disables refresh during retrieval", () => {
    cy.intercept("GET", endpoint, {
      statusCode: 200,
      delay: 1500,
      body: {
        submissions: initialSubmissions,
      },
    }).as("delayedSubmissions");

    cy.mount(<MySubmissions />);

    cy.get('[role="status"]').should(
      "contain.text",
      "Loading your submissions...",
    );

    cy.get('[data-cy="refresh-submissions"]').should("be.disabled");

    cy.get('[data-cy="submission-count-total"]').should("not.exist");

    cy.wait("@delayedSubmissions");

    cy.get('[data-cy="submission-card"]').should("have.length", 4);

    cy.get('[role="status"]').should("not.exist");

    cy.get('[data-cy="refresh-submissions"]').should("be.enabled");
  });

  // Test 14: Empty submission history.
  it("displays an empty state and zero counts when no submissions exist", () => {
    submissions = [];

    mountSubmissions();

    cy.contains("No submissions yet").should("be.visible");

    cy.contains("Images you upload to the gallery will appear here.").should(
      "be.visible",
    );

    cy.get('[data-cy="submission-card"]').should("not.exist");

    ["total", "pending", "approved", "rejected", "removed"].forEach(
      (status) => {
        verifyCount(status, 0);
      },
    );

    cy.get("@getPreview.all").should("have.length", 0);
  });

  // Test 15: Retrieval failure and recovery.
  it("displays an API error and recovers after refreshing", () => {
    cy.intercept("GET", endpoint, {
      statusCode: 500,
      body: {
        error: "Could not retrieve your submissions.",
      },
    }).as("failedSubmissions");

    cy.mount(<MySubmissions />);

    cy.wait("@failedSubmissions");

    cy.get('[role="alert"]').should(
      "contain.text",
      "Could not retrieve your submissions.",
    );

    cy.contains("Unable to display submissions").should("be.visible");

    cy.contains("Use the Refresh button to try again.").should("be.visible");

    cy.get('[data-cy="submission-count-total"]').should("not.exist");

    cy.intercept("GET", endpoint, {
      statusCode: 200,
      body: {
        submissions: initialSubmissions,
      },
    }).as("recoveredSubmissions");

    cy.get('[data-cy="refresh-submissions"]').should("be.enabled").click();

    cy.wait("@recoveredSubmissions");

    cy.get('[data-cy="submission-card"]').should("have.length", 4);

    cy.get('[role="alert"]').should("not.exist");

    verifyCount("total", 4);
  });

  // ============================================================
  // REFRESH FUNCTIONALITY
  // ============================================================

  // Test 16: Updated moderation statuses.
  it("updates submission statuses, counts and previews after refreshing", () => {
    mountSubmissions();

    getCard(4)
      .find('[data-cy="submission-status"]')
      .should("have.text", "Pending");

    // Simulate moderation changes made on the backend.
    cy.then(() => {
      submissions = submissions.map((submission) => {
        if (submission.id === 4) {
          return {
            ...submission,
            status: "approved",
          };
        }

        if (submission.id === 3) {
          return {
            ...submission,
            status: "removed",
            imageUrl: null,
          };
        }

        return submission;
      });
    });

    cy.get('[data-cy="refresh-submissions"]').click();

    cy.wait("@getSubmissions");

    getCard(4)
      .find('[data-cy="submission-status"]')
      .should("have.text", "Approved");

    getCard(3)
      .find('[data-cy="submission-status"]')
      .should("have.text", "Removed");

    getCard(3)
      .find('[data-cy="submission-unavailable"]')
      .should("contain.text", "This image was removed from the gallery.");

    getCard(3).find('[data-cy="submission-preview"]').should("not.exist");

    cy.get('[data-cy="submission-preview"]').should("have.length", 1);

    verifyCount("total", 4);
    verifyCount("pending", 0);
    verifyCount("approved", 1);
    verifyCount("rejected", 1);
    verifyCount("removed", 2);
  });
});
