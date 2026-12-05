/**
 * ============================================================
 * My Submissions E2E Tests
 * ------------------------------------------------------------
 * Tests authenticated navigation, submission history, image
 * submission, moderation statuses, refresh and logout.
 *
 * Backend responses are simulated to avoid modifying the
 * shared database or gallery files.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

describe("My Submissions Page", () => {
  const endpoint = "/api/gallery/my-submissions";

  const accountButton = '[data-cy="signed-in-user"]';
  const accountDropdown = '[data-cy="account-dropdown"]';
  const submissionsLink = '[data-cy="my-submissions-link"]';
  const refreshButton = '[data-cy="refresh-submissions"]';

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

  let submissions;

  // ============================================================
  // SETUP
  // ============================================================

  beforeEach(() => {
    cy.viewport(1920, 1080);

    submissions = initialSubmissions.map((submission) => ({ ...submission }));

    // Simulate personal submission history.
    cy.intercept("GET", endpoint, (req) => {
      req.reply({
        statusCode: 200,
        body: {
          submissions,
        },
      });
    }).as("getSubmissions");

    // Simulate protected image previews.
    cy.intercept("GET", /\/api\/gallery\/my-submissions\/\d+\/preview$/, {
      statusCode: 200,
      headers: {
        "content-type": "image/png",
      },
      fixture: "moderation-preview.png,null",
    }).as("getPreview");

    // Avoid depending on existing gallery photographs.
    cy.intercept("GET", "/api/gallery/approved", {
      statusCode: 200,
      body: {
        images: [],
      },
    }).as("getApprovedImages");

    // Simulate successful uploads and update submission history.
    cy.intercept("POST", "/api/gallery/uploads", (req) => {
      const newSubmission = {
        id: 5,
        filename: "new-submission.png",
        status: "pending",
        uploadDate: new Date().toISOString(),
        imageUrl: `${endpoint}/5/preview`,
      };

      submissions = [newSubmission, ...submissions];

      req.reply({
        statusCode: 200,
        body: {
          message: "Images submitted successfully.",
          files: [newSubmission.filename],
        },
      });
    }).as("uploadImages");
  });

  // ============================================================
  // HELPERS
  // ============================================================

  function createTestToken(userType) {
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
      exp: now + 3600,
    };

    function encode(value) {
      return btoa(JSON.stringify(value))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    }

    return `${encode(header)}.${encode(payload)}.testsignature`;
  }

  function visitAs(path, userType = null) {
    cy.visit(path, {
      onBeforeLoad(win) {
        win.sessionStorage.clear();

        if (userType) {
          win.sessionStorage.setItem("token", createTestToken(userType));
        }
      },
    });
  }

  function openAccountDropdown() {
    cy.get(accountButton).should("be.visible").click();

    cy.get(accountDropdown).should("be.visible");
  }

  function navigateToSubmissions() {
    openAccountDropdown();

    cy.get(submissionsLink).should("be.visible").click();

    cy.location("pathname").should("eq", "/my-submissions");

    cy.contains("h1", "My Submissions").should("be.visible");

    cy.wait("@getSubmissions");

    cy.get(refreshButton).should("be.enabled");

    cy.get(accountDropdown).should("not.exist");
  }

  function visitSubmissions(userType = "user") {
    visitAs("/my-submissions", userType);

    cy.location("pathname").should("eq", "/my-submissions");

    cy.wait("@getSubmissions");

    cy.get(refreshButton).should("be.enabled");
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

  function verifyStatus(id, status) {
    getCard(id)
      .find('[data-cy="submission-status"]')
      .should("have.text", status);
  }

  function verifyPreview(id) {
    getCard(id)
      .find('[data-cy="submission-preview"] img')
      .should("be.visible")
      .and(($img) => {
        expect($img[0].naturalWidth).to.be.greaterThan(0);
      });
  }

  // ============================================================
  // AUTHENTICATION AND NAVIGATION
  // ============================================================

  // Test 1: Unauthenticated direct access.
  it("redirects unauthenticated visitors to the login page", () => {
    visitAs("/my-submissions");

    cy.location("pathname").should("eq", "/login");

    cy.contains("h1", "My Submissions").should("not.exist");

    cy.get('[data-cy="submission-card"]').should("not.exist");

    cy.get("@getSubmissions.all").should("have.length", 0);
  });

  // Test 2: Regular user navigation.
  it("allows regular users to navigate to My Submissions", () => {
    visitAs("/", "user");

    navigateToSubmissions();

    cy.get('[data-cy="submission-card"]').should("have.length", 4);

    cy.get(accountButton).should("contain.text", "CypressTestUser");
  });

  // Test 3: Administrator navigation.
  it("allows administrators to navigate to their personal submissions", () => {
    visitAs("/", "admin");

    navigateToSubmissions();

    cy.get('[data-cy="submission-card"]').should("have.length", 4);

    cy.get(accountButton).should("contain.text", "CypressTestUser");
  });

  // ============================================================
  // SUBMISSION HISTORY
  // ============================================================

  // Test 4: History and summary counts.
  it("displays submission history and the correct summary counts", () => {
    visitSubmissions();

    cy.get('[data-cy="submission-card"]')
      .should("have.length", 4)
      .each(($card, index) => {
        cy.wrap($card).should(
          "have.attr",
          "data-submission-id",
          String(initialSubmissions[index].id),
        );
      });

    verifyCount("total", 4);
    verifyCount("pending", 1);
    verifyCount("approved", 1);
    verifyCount("rejected", 1);
    verifyCount("removed", 1);

    verifyStatus(4, "Pending");
    verifyStatus(3, "Approved");
    verifyStatus(2, "Rejected");
    verifyStatus(1, "Removed");
  });

  // ============================================================
  // IMAGE SUBMISSION WORKFLOW
  // ============================================================

  // Test 5: Upload an image and view its pending status.
  it("displays newly uploaded images as pending submissions", () => {
    submissions = [];

    visitAs("/gallery", "user");

    cy.window().then((win) => {
      cy.stub(win, "alert").as("alertStub");
    });

    cy.get('[data-cy="authenticated-upload"]').should("be.visible");

    cy.get('input[type="file"]').selectFile(
      "cypress/fixtures/moderation-preview.png",
    );

    cy.get('img[alt^="Uploaded"]').should("have.length", 1);

    cy.get("#submit-button").should("be.visible").click();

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

    cy.get('img[alt^="Uploaded"]').should("not.exist");

    navigateToSubmissions();

    cy.get('[data-cy="submission-card"]').should("have.length", 1);

    verifyStatus(5, "Pending");
    verifyPreview(5);

    verifyCount("total", 1);
    verifyCount("pending", 1);
    verifyCount("approved", 0);
    verifyCount("rejected", 0);
    verifyCount("removed", 0);
  });

  // ============================================================
  // MODERATION STATUS DISPLAY
  // ============================================================

  // Test 6: Approved submissions.
  it("displays approved submissions with available image previews", () => {
    visitSubmissions();

    verifyStatus(3, "Approved");
    verifyPreview(3);

    getCard(3).find('[data-cy="submission-preview"]').click();

    cy.get('[role="dialog"][aria-label="Submission image preview"]')
      .should("be.visible")
      .within(() => {
        cy.get("img")
          .should("be.visible")
          .and("have.attr", "alt", "Submission 3");

        cy.contains("Approved").should("be.visible");
      });

    cy.get('button[aria-label="Close image preview"]').click();

    cy.get('[role="dialog"][aria-label="Submission image preview"]').should(
      "not.exist",
    );
  });

  // Test 7: Rejected submissions.
  it("retains rejected submissions without displaying their images", () => {
    visitSubmissions();

    verifyStatus(2, "Rejected");

    getCard(2)
      .find('[data-cy="submission-unavailable"]')
      .should("contain.text", "This submission was rejected.");

    getCard(2).find('[data-cy="submission-preview"]').should("not.exist");

    verifyCount("rejected", 1);
    verifyCount("total", 4);
  });

  // Test 8: Removed submissions.
  it("retains removed submissions without displaying their images", () => {
    visitSubmissions();

    verifyStatus(1, "Removed");

    getCard(1)
      .find('[data-cy="submission-unavailable"]')
      .should("contain.text", "This image was removed from the gallery.");

    getCard(1).find('[data-cy="submission-preview"]').should("not.exist");

    verifyCount("removed", 1);
    verifyCount("total", 4);
  });

  // ============================================================
  // REFRESH FUNCTIONALITY
  // ============================================================

  // Test 9: Moderation status changes.
  it("retrieves updated moderation statuses when refreshed", () => {
    visitSubmissions();

    verifyStatus(4, "Pending");
    verifyStatus(3, "Approved");

    // Simulate an administrator approving one image
    // and removing another.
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

    cy.get(refreshButton).click();

    cy.wait("@getSubmissions");

    cy.get(refreshButton).should("be.enabled");

    verifyStatus(4, "Approved");
    verifyStatus(3, "Removed");

    verifyPreview(4);

    getCard(3).find('[data-cy="submission-preview"]').should("not.exist");

    getCard(3)
      .find('[data-cy="submission-unavailable"]')
      .should("contain.text", "This image was removed from the gallery.");

    verifyCount("total", 4);
    verifyCount("pending", 0);
    verifyCount("approved", 1);
    verifyCount("rejected", 1);
    verifyCount("removed", 2);
  });

  // ============================================================
  // LOGOUT
  // ============================================================

  // Test 10: Logout while viewing protected submissions.
  it("redirects users to login when they log out from My Submissions", () => {
    visitSubmissions();

    cy.get('[data-cy="submission-card"]').should("have.length", 4);

    openAccountDropdown();

    cy.get('[data-cy="account-logout"]').should("be.visible").click();

    cy.location("pathname").should("eq", "/login");

    cy.window().should((win) => {
      expect(win.sessionStorage.getItem("token")).to.equal(null);
    });

    cy.get(accountButton).should("not.exist");

    cy.get(accountDropdown).should("not.exist");

    cy.get('[data-cy="submission-card"]').should("not.exist");

    cy.contains("h1", "My Submissions").should("not.exist");

    cy.get('a[aria-label="Log in"]').should("be.visible");

    cy.get('a[aria-label="Sign up"]').should("be.visible");
  });
});
