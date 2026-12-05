/**
 * ============================================================
 * Approved Image Removal Integration Tests
 * ------------------------------------------------------------
 * Tests actual administrator removal of approved photographs,
 * including authentication, authorization, database integrity,
 * filesystem deletion and legacy image compatibility.
 *
 * No API responses are mocked.
 * Only temporary test accounts and photographs are used.
 *
 * @author Lee Jonah
 * @lastupdated December 2026
 * ============================================================
 */

describe("Approved Image Removal Integration", () => {
  let regularAccount;
  let adminAccount;

  let regularToken;
  let adminToken;
  let expiredAdminToken;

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

  function removeImage(filename, token) {
    return request(
      "DELETE",
      `/api/admin/images/approved/${encodeURIComponent(filename)}`,
      token,
    );
  }

  function createForgedAdminToken() {
    const now = Math.floor(Date.now() / 1000);

    const header = {
      alg: "HS256",
      typ: "JWT",
    };

    const payload = {
      UID: adminAccount.uid,
      username: adminAccount.username,
      userType: "admin",
      iat: now,
      exp: now + 3600,
    };

    function encode(value) {
      return btoa(JSON.stringify(value))
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");
    }

    return `${encode(header)}.${encode(payload)}.fakesignature`;
  }

  function uploadImage() {
    return cy.fixture("moderation-preview.png", null)
      .then((contents) => {
        return cy.window().then(async (win) => {
          const formData = new win.FormData();

          const file = new win.File(
            [new Uint8Array(contents)],
            "removal-integration-test.png",
            { type: "image/png" },
          );

          formData.append("images", file);

          const response = await win.fetch(
            "/api/gallery/uploads",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${regularToken}`,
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

        return response.body.files[0];
      });
  }

  function getImageRecord(filename) {
    return cy.task("getImageTestRecords", {
      uid: regularAccount.uid,
    }).then((records) => {
      const record = records.find(
        (image) => image.filename === filename,
      );

      expect(record, "Database image record")
        .to.exist;

      return record;
    });
  }

  function verifyFileState(filename, approved, unapproved) {
    cy.task("getImageTestFileState", {
      uid: regularAccount.uid,
      filename,
    }).should("deep.equal", {
      approved,
      unapproved,
    });
  }

  function verifyPublicGallery(
    filename,
    visible,
    expectedUsername = regularAccount.username,
  ) {
    request("GET", "/api/gallery/approved")
      .then((response) => {
        expect(response.status).to.equal(200);

        const image = response.body.images.find(
          (item) =>
            item.imageUrl ===
            `/api/gallery/approved/${encodeURIComponent(filename)}`,
        );

        if (visible) {
          expect(image).to.exist;

          expect(image.username)
            .to.equal(expectedUsername);
        } else {
          expect(image).to.be.undefined;
        }
      });
  }

  function verifyPublicImage(filename, available) {
    request(
      "GET",
      `/api/gallery/approved/${encodeURIComponent(filename)}`,
    ).then((response) => {
      if (available) {
        expect(response.status).to.equal(200);

        expect(response.headers["content-type"])
          .to.include("image/png");
      } else {
        expect(response.status).to.equal(404);
      }
    });
  }

  function approveImage(filename) {
    return getImageRecord(filename)
      .then((record) => {
        return request(
          "POST",
          `/api/admin/images/${record.id}/approve`,
          adminToken,
        );
      })
      .then((response) => {
        expect(response.status).to.equal(200);

        expect(response.body.message)
          .to.equal("Image approved successfully.");

        return filename;
      });
  }

  function createApprovedImage() {
    return uploadImage().then((filename) => {
      return approveImage(filename);
    });
  }

  function verifyApprovedImagePreserved(filename) {
    getImageRecord(filename).then((record) => {
      expect(record.status).to.equal("approved");

      expect(record.uid)
        .to.equal(regularAccount.uid);
    });

    verifyFileState(filename, true, false);

    verifyPublicGallery(filename, true);

    verifyPublicImage(filename, true);
  }

  function verifyRemovedImage(filename) {
    getImageRecord(filename).then((record) => {
      expect(record.status).to.equal("removed");

      expect(record.uid)
        .to.equal(regularAccount.uid);

      expect(record.uid)
        .not.to.equal(adminAccount.uid);

      expect(record.filename).to.equal(filename);
    });

    verifyFileState(filename, false, false);

    verifyPublicGallery(filename, false);

    verifyPublicImage(filename, false);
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
        { uid: adminAccount.uid },
        { log: false },
      );
    }).then((token) => {
      expiredAdminToken = token;
    });
  });

  beforeEach(() => {
    cy.visit("/");
  });

  // ============================================================
  // CLEANUP
  // ============================================================

  after(() => {
    cy.task("cleanupLegacyImageTestFiles");

    if (regularAccount) {
      cy.task("cleanupImageTestRecords", {
        uid: regularAccount.uid,
      });

      cy.task("getImageTestRecords", {
        uid: regularAccount.uid,
      }).should("have.length", 0);

      cy.task("deleteImageTestAccount", {
        uid: regularAccount.uid,
      }).should("equal", 1);
    }

    if (adminAccount) {
      cy.task("deleteImageTestAccount", {
        uid: adminAccount.uid,
      }).should("equal", 1);
    }
  });

  // ============================================================
  // AUTHENTICATION AND AUTHORIZATION
  // ============================================================

  // Test 1: Missing authentication.
  it("rejects approved image removal without authentication", () => {
    createApprovedImage().then((filename) => {
      removeImage(filename).then((response) => {
        expect(response.status).to.equal(401);

        expect(response.body.error)
          .to.equal("Authentication required.");
      });

      verifyApprovedImagePreserved(filename);
    });
  });

  // Test 2: Invalid token.
  it("rejects approved image removal with an invalid JWT", () => {
    createApprovedImage().then((filename) => {
      removeImage(filename, "invalid-token")
        .then((response) => {
          expect(response.status).to.equal(401);

          expect(response.body.error)
            .to.equal("Invalid or expired session.");
        });

      verifyApprovedImagePreserved(filename);
    });
  });

  // Test 3: Forged administrator token.
  it("rejects approved image removal with a forged administrator JWT", () => {
    createApprovedImage().then((filename) => {
      removeImage(filename, createForgedAdminToken())
        .then((response) => {
          expect(response.status).to.equal(401);

          expect(response.body.error)
            .to.equal("Invalid or expired session.");
        });

      verifyApprovedImagePreserved(filename);
    });
  });

  // Test 4: Correctly signed expired administrator token.
  it("rejects approved image removal with an expired administrator JWT", () => {
    createApprovedImage().then((filename) => {
      removeImage(filename, expiredAdminToken)
        .then((response) => {
          expect(response.status).to.equal(401);

          expect(response.body.error)
            .to.equal("Invalid or expired session.");
        });

      verifyApprovedImagePreserved(filename);
    });
  });

  // Test 5: Regular user authorization.
  it("prevents regular users from removing their own approved photographs", () => {
    createApprovedImage().then((filename) => {
      removeImage(filename, regularToken)
        .then((response) => {
          expect(response.status).to.equal(403);

          expect(response.body.error)
            .to.equal("Administrator access required.");
        });

      verifyApprovedImagePreserved(filename);
    });
  });

  // ============================================================
  // FILENAME VALIDATION
  // ============================================================

  // Test 6: Invalid extension.
  it("rejects filenames with unsupported extensions", () => {
    removeImage("invalid-image.txt", adminToken)
      .then((response) => {
        expect(response.status).to.equal(400);

        expect(response.body.error)
          .to.equal("Invalid image filename.");
      });
  });

  // Test 7: Path traversal.
  it("rejects filenames containing encoded path separators", () => {
    uploadImage().then((filename) => {
      // Target only a disposable pending test photograph.
      const traversalFilename =
        `../unapproved/${filename}`;

      removeImage(traversalFilename, adminToken)
        .then((response) => {
          expect(response.status).to.equal(400);

          expect(response.body.error)
            .to.equal("Invalid image filename.");
        });

      getImageRecord(filename)
        .its("status")
        .should("equal", "pending");

      verifyFileState(filename, false, true);
    });
  });

  // Test 8: Nonexistent photograph.
  it("returns 404 when an approved photograph does not exist", () => {
    // Generate a unique filename using a tracked legacy file,
    // then remove it before testing the nonexistent-file response.
    cy.task("createLegacyImageTestFile")
      .then((filename) => {
        removeImage(filename, adminToken)
          .its("status")
          .should("equal", 200);

        removeImage(filename, adminToken)
          .then((response) => {
            expect(response.status).to.equal(404);

            expect(response.body.error)
              .to.equal("Approved image unavailable.");
          });
      });
  });

  // ============================================================
  // IMAGE STATUS RESTRICTIONS
  // ============================================================

  // Test 9: Pending image.
  it("prevents approved image removal from deleting pending photographs", () => {
    uploadImage().then((filename) => {
      removeImage(filename, adminToken)
        .then((response) => {
          expect(response.status).to.equal(409);

          expect(response.body.error)
            .to.equal(
              "Image is no longer approved or is unavailable.",
            );
        });

      getImageRecord(filename)
        .its("status")
        .should("equal", "pending");

      verifyFileState(filename, false, true);

      verifyPublicGallery(filename, false);
    });
  });

  // Test 10: Rejected image.
  it("prevents approved image removal from modifying rejected photographs", () => {
    uploadImage().then((filename) => {
      getImageRecord(filename).then((record) => {
        request(
          "POST",
          `/api/admin/images/${record.id}/reject`,
          adminToken,
        ).its("status").should("equal", 200);

        removeImage(filename, adminToken)
          .its("status")
          .should("equal", 409);

        getImageRecord(filename)
          .its("status")
          .should("equal", "rejected");

        verifyFileState(filename, false, false);

        verifyPublicGallery(filename, false);
      });
    });
  });

  // ============================================================
  // SUCCESSFUL REMOVAL AND DATA INTEGRITY
  // ============================================================

  // Test 11: Successful removal.
  it("removes an approved photograph while preserving its database record and uploader ownership", () => {
    createApprovedImage().then((filename) => {
      getImageRecord(filename).then((originalRecord) => {
        verifyApprovedImagePreserved(filename);

        removeImage(filename, adminToken)
          .then((response) => {
            expect(response.status).to.equal(200);

            expect(response.body.message)
              .to.equal("Image removed successfully.");
          });

        verifyRemovedImage(filename);

        getImageRecord(filename).then((updatedRecord) => {
          expect(updatedRecord.id)
            .to.equal(originalRecord.id);

          expect(updatedRecord.uid)
            .to.equal(originalRecord.uid);

          expect(updatedRecord.filename)
            .to.equal(originalRecord.filename);
        });

        request(
          "GET",
          "/api/admin/images/pending",
          adminToken,
        ).then((response) => {
          expect(response.status).to.equal(200);

          expect(
            response.body.images.some(
              (image) => image.id === originalRecord.id,
            ),
          ).to.equal(false);
        });
      });
    });
  });

  // Test 12: Repeated removal.
  it("prevents repeated removal of an already removed photograph", () => {
    createApprovedImage().then((filename) => {
      removeImage(filename, adminToken)
        .its("status")
        .should("equal", 200);

      removeImage(filename, adminToken)
        .then((response) => {
          expect(response.status).to.equal(409);

          expect(response.body.error)
            .to.equal(
              "Image is no longer approved or is unavailable.",
            );
        });

      verifyRemovedImage(filename);
    });
  });

  // ============================================================
  // LEGACY PHOTOGRAPH COMPATIBILITY
  // ============================================================

  // Test 13: Remove a photograph without a database record.
  it("allows administrators to remove legacy photographs without database records", () => {
    cy.task("createLegacyImageTestFile")
      .then((filename) => {
        cy.task("getLegacyImageTestState", {
          filename,
        }).should("deep.equal", {
          exists: true,
          databaseRecords: 0,
        });

        verifyPublicGallery(filename, true, null);

        verifyPublicImage(filename, true);

        removeImage(filename, adminToken)
          .then((response) => {
            expect(response.status).to.equal(200);

            expect(response.body.message)
              .to.equal("Image removed successfully.");
          });

        cy.task("getLegacyImageTestState", {
          filename,
        }).should("deep.equal", {
          exists: false,
          databaseRecords: 0,
        });

        verifyPublicGallery(filename, false);

        verifyPublicImage(filename, false);
      });
  });

  // Test 14: Repeated legacy removal.
  it("returns 404 when attempting to remove an already removed legacy photograph", () => {
    cy.task("createLegacyImageTestFile")
      .then((filename) => {
        removeImage(filename, adminToken)
          .its("status")
          .should("equal", 200);

        removeImage(filename, adminToken)
          .then((response) => {
            expect(response.status).to.equal(404);

            expect(response.body.error)
              .to.equal("Approved image unavailable.");
          });

        cy.task("getLegacyImageTestState", {
          filename,
        }).should("deep.equal", {
          exists: false,
          databaseRecords: 0,
        });

        verifyPublicGallery(filename, false);
      });
  });
});