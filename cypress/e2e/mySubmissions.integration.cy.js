
/**
 * ============================================================
 * My Submissions Integration Tests
 * ------------------------------------------------------------
 * Tests authenticated submission retrieval, image ownership,
 * moderation statuses, protected previews and account isolation.
 *
 * No API responses are mocked.
 * Only temporary test accounts and photographs are used.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

describe("My Submissions Integration", () => {
  const endpoint = "/api/gallery/my-submissions";

  let regularAccount;
  let otherAccount;
  let adminAccount;

  let regularToken;
  let otherToken;
  let adminToken;
  let expiredToken;

  // ============================================================
  // HELPERS
  // ============================================================

  function login(account) {
    return cy.request({
      method: "POST",
      url: "/api/login",
      body: {
        postIdentifier: account.username,
        postPassword: account.password,
      },
      log: false,
    }).then((response) => {
      expect(response.status).to.equal(200);

      expect(response.body.token)
        .to.be.a("string")
        .and.not.be.empty;

      return response.body.token;
    });
  }

  function request(method, url, token) {
    return cy.request({
      method,
      url,
      headers: token
        ? { Authorization: `Bearer ${token}` }
        : {},
      failOnStatusCode: false,
      log: false,
    });
  }

  function getSubmissions(token) {
    return request("GET", endpoint, token)
      .then((response) => {
        expect(response.status).to.equal(200);

        expect(response.body.submissions)
          .to.be.an("array");

        expect(response.headers["cache-control"])
          .to.include("no-store");

        return response.body.submissions;
      });
  }

  function getPreview(id, token) {
    return request(
      "GET",
      `${endpoint}/${id}/preview`,
      token,
    );
  }

  function uploadImage(
    token = regularToken,
    account = regularAccount,
  ) {
    return cy.fixture("moderation-preview.png", null)
      .then((contents) => {
        return cy.window().then(async (win) => {
          const formData = new win.FormData();

          const file = new win.File(
            [new Uint8Array(contents)],
            "submissions-integration-test.png",
            { type: "image/png" },
          );

          formData.append("images", file);

          const response = await win.fetch(
            "/api/gallery/uploads",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
              },
              body: formData,
            },
          );

          return {
            status: response.status,
            body: await response.json(),
          };
        });
      })
      .then((response) => {
        expect(response.status).to.equal(200);

        expect(response.body.files)
          .to.have.length(1);

        const filename = response.body.files[0];

        return cy.task("getImageTestRecords", {
          uid: account.uid,
        }).then((records) => {
          const record = records.find(
            (image) => image.filename === filename,
          );

          expect(record, "Database image record")
            .to.exist;

          expect(record.uid).to.equal(account.uid);
          expect(record.status).to.equal("pending");

          return record;
        });
      });
  }

  function moderateImage(record, action) {
    return request(
      "POST",
      `/api/admin/images/${record.id}/${action}`,
      adminToken,
    ).then((response) => {
      expect(response.status).to.equal(200);

      return record;
    });
  }

  function removeImage(record) {
    return request(
      "DELETE",
      `/api/admin/images/approved/${encodeURIComponent(
        record.filename,
      )}`,
      adminToken,
    ).then((response) => {
      expect(response.status).to.equal(200);

      return record;
    });
  }

  function verifySubmission(
    record,
    expectedStatus,
    previewAvailable,
    token = regularToken,
  ) {
    return getSubmissions(token)
      .then((submissions) => {
        const submission = submissions.find(
          (image) => image.id === record.id,
        );

        expect(submission, "Submission record")
          .to.exist;

        expect(submission.filename)
          .to.equal(record.filename);

        expect(submission.status)
          .to.equal(expectedStatus);

        expect(submission.uploadDate)
          .to.be.a("string");

        expect(
          Number.isNaN(Date.parse(submission.uploadDate)),
        ).to.equal(false);

        expect(submission.imageUrl).to.equal(
          previewAvailable
            ? `${endpoint}/${record.id}/preview`
            : null,
        );

        return submission;
      });
  }

  function verifyAvailablePreview(id, token) {
    return getPreview(id, token)
      .then((response) => {
        expect(response.status).to.equal(200);

        expect(response.headers["content-type"])
          .to.include("image/png");

        expect(response.headers["cache-control"])
          .to.include("no-store");

        expect(
          response.headers["x-content-type-options"],
        ).to.equal("nosniff");

        expect(response.body).to.not.be.empty;
      });
  }

  // ============================================================
  // SETUP
  // ============================================================

  before(() => {
    cy.task(
      "createImageTestAccount",
      { userType: "user" },
      { log: false },
    ).then((account) => {
      regularAccount = account;

      return login(account);
    }).then((token) => {
      regularToken = token;
    });

    cy.task(
      "createImageTestAccount",
      { userType: "user" },
      { log: false },
    ).then((account) => {
      otherAccount = account;

      return login(account);
    }).then((token) => {
      otherToken = token;
    });

    cy.task(
      "createImageTestAccount",
      { userType: "admin" },
      { log: false },
    ).then((account) => {
      adminAccount = account;

      return login(account);
    }).then((token) => {
      adminToken = token;
    });

    cy.then(() => {
      return cy.task(
        "createExpiredImageTestToken",
        { uid: regularAccount.uid },
        { log: false },
      );
    }).then((token) => {
      expiredToken = token;
    });
  });

  beforeEach(() => {
    cy.visit("/");
  });

  // ============================================================
  // CLEANUP
  // ============================================================

  after(() => {
    [
      regularAccount,
      otherAccount,
      adminAccount,
    ].filter(Boolean).forEach((account) => {
      cy.task("cleanupImageTestRecords", {
        uid: account.uid,
      });

      cy.task("getImageTestRecords", {
        uid: account.uid,
      }).should("have.length", 0);

      cy.task("deleteImageTestAccount", {
        uid: account.uid,
      }).should("equal", 1);
    });
  });

  // ============================================================
  // AUTHENTICATION
  // ============================================================

  // Test 1: Missing authentication.
  it("rejects submission retrieval without authentication", () => {
    request("GET", endpoint)
      .then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Authentication required.");
      });
  });

  // Test 2: Invalid token.
  it("rejects submission retrieval with an invalid JWT", () => {
    request("GET", endpoint, "invalid-token")
      .then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Invalid or expired session.");
      });
  });

  // Test 3: Expired token.
  it("rejects submission retrieval with an expired JWT", () => {
    request("GET", endpoint, expiredToken)
      .then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Invalid or expired session.");
      });
  });

  // Test 4: Preview authentication.
  it("rejects image previews without authentication", () => {
    uploadImage().then((record) => {
      getPreview(record.id)
        .its("status")
        .should("equal", 401);
    });
  });

  // Test 5: Invalid preview token.
  it("rejects image previews with an invalid JWT", () => {
    uploadImage().then((record) => {
      getPreview(record.id, "invalid-token")
        .its("status")
        .should("equal", 401);
    });
  });

  // Test 6: Expired preview token.
  it("rejects image previews with an expired JWT", () => {
    uploadImage().then((record) => {
      getPreview(record.id, expiredToken)
        .its("status")
        .should("equal", 401);
    });
  });

  // ============================================================
  // SUBMISSION RETRIEVAL
  // ============================================================

  // Test 7: Empty submission history.
  it("returns an empty history for an account without submissions", () => {
    getSubmissions(otherToken)
      .should("deep.equal", []);
  });

  // Test 8: Pending submission retrieval.
  it("returns pending submissions with protected preview URLs", () => {
    uploadImage().then((record) => {
      verifySubmission(record, "pending", true);

      cy.task("getImageTestFileState", {
        uid: regularAccount.uid,
        filename: record.filename,
      }).should("deep.equal", {
        approved: false,
        unapproved: true,
      });
    });
  });

  // Test 9: Pending image preview.
  it("allows uploaders to preview their own pending images", () => {
    uploadImage().then((record) => {
      verifyAvailablePreview(record.id, regularToken);
    });
  });

  // Test 10: Newest-first ordering.
  it("returns submissions in newest-first order", () => {
    uploadImage().then((firstRecord) => {
      uploadImage().then((secondRecord) => {
        getSubmissions(regularToken)
          .then((submissions) => {
            expect(submissions[0].id)
              .to.equal(secondRecord.id);

            expect(submissions[1].id)
              .to.equal(firstRecord.id);

            for (
              let i = 1;
              i < submissions.length;
              i++
            ) {
              const previous = submissions[i - 1];
              const current = submissions[i];

              const previousDate = Date.parse(
                previous.uploadDate,
              );

              const currentDate = Date.parse(
                current.uploadDate,
              );

              expect(previousDate)
                .to.be.at.least(currentDate);

              if (previousDate === currentDate) {
                expect(previous.id)
                  .to.be.greaterThan(current.id);
              }
            }
          });
      });
    });
  });

  // ============================================================
  // ACCOUNT ISOLATION
  // ============================================================

  // Test 11: Submission ownership.
  it("returns only submissions belonging to the authenticated account", () => {
    uploadImage().then((regularRecord) => {
      uploadImage(
        otherToken,
        otherAccount,
      ).then((otherRecord) => {
        getSubmissions(regularToken)
          .then((submissions) => {
            const ids = submissions.map(
              (image) => image.id,
            );

            expect(ids).to.include(regularRecord.id);
            expect(ids).not.to.include(otherRecord.id);
          });

        getSubmissions(otherToken)
          .then((submissions) => {
            const ids = submissions.map(
              (image) => image.id,
            );

            expect(ids).to.include(otherRecord.id);
            expect(ids).not.to.include(regularRecord.id);
          });
      });
    });
  });

  // Test 12: Cross-account preview protection.
  it("prevents regular users from previewing another user's pending images", () => {
    uploadImage().then((record) => {
      getPreview(record.id, otherToken)
        .then((response) => {
          expect(response.status).to.equal(404);

          expect(response.body.error)
            .to.equal("Submission unavailable.");
        });

      verifyAvailablePreview(record.id, regularToken);
    });
  });

  // Test 13: Administrator ownership restrictions.
  it("restricts administrators to their own personal submissions", () => {
    uploadImage().then((regularRecord) => {
      uploadImage(
        adminToken,
        adminAccount,
      ).then((adminRecord) => {
        getSubmissions(adminToken)
          .then((submissions) => {
            const ids = submissions.map(
              (image) => image.id,
            );

            expect(ids).to.include(adminRecord.id);

            expect(ids)
              .not.to.include(regularRecord.id);
          });

        getPreview(regularRecord.id, adminToken)
          .its("status")
          .should("equal", 404);

        verifySubmission(
          adminRecord,
          "pending",
          true,
          adminToken,
        );

        verifyAvailablePreview(
          adminRecord.id,
          adminToken,
        );
      });
    });
  });

  // ============================================================
  // MODERATION STATUS CHANGES
  // ============================================================

  // Test 14: Approved submissions.
  it("retains approved submissions and allows their owners to preview them", () => {
    uploadImage()
      .then((record) => {
        return moderateImage(record, "approve");
      })
      .then((record) => {
        verifySubmission(record, "approved", true);

        verifyAvailablePreview(record.id, regularToken);

        cy.task("getImageTestFileState", {
          uid: regularAccount.uid,
          filename: record.filename,
        }).should("deep.equal", {
          approved: true,
          unapproved: false,
        });
      });
  });

  // Test 15: Rejected submissions.
  it("retains rejected submissions without accessible image previews", () => {
    uploadImage()
      .then((record) => {
        return moderateImage(record, "reject");
      })
      .then((record) => {
        verifySubmission(record, "rejected", false);

        getPreview(record.id, regularToken)
          .its("status")
          .should("equal", 404);

        cy.task("getImageTestFileState", {
          uid: regularAccount.uid,
          filename: record.filename,
        }).should("deep.equal", {
          approved: false,
          unapproved: false,
        });
      });
  });

  // Test 16: Removed submissions.
  it("retains removed submissions without accessible image previews", () => {
    uploadImage()
      .then((record) => {
        return moderateImage(record, "approve");
      })
      .then((record) => {
        return removeImage(record);
      })
      .then((record) => {
        verifySubmission(record, "removed", false);

        getPreview(record.id, regularToken)
          .its("status")
          .should("equal", 404);

        cy.task("getImageTestFileState", {
          uid: regularAccount.uid,
          filename: record.filename,
        }).should("deep.equal", {
          approved: false,
          unapproved: false,
        });
      });
  });

  // Test 17: Approved preview ownership.
  it("enforces ownership on personal previews of approved images", () => {
    uploadImage()
      .then((record) => {
        return moderateImage(record, "approve");
      })
      .then((record) => {
        getPreview(record.id, otherToken)
          .its("status")
          .should("equal", 404);

        getPreview(record.id, adminToken)
          .its("status")
          .should("equal", 404);

        verifyAvailablePreview(record.id, regularToken);
      });
  });

  // ============================================================
  // INVALID REQUESTS
  // ============================================================

  // Test 18: Invalid image IDs.
  it("rejects invalid submission preview IDs", () => {
    ["abc", "0", "-1", "1.5"].forEach((id) => {
      getPreview(id, regularToken)
        .then((response) => {
          expect(response.status).to.equal(400);

          expect(response.body.error)
            .to.equal("Invalid image ID.");
        });
    });
  });
});
