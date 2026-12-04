
/**
 * ============================================================
 * Image Moderation Integration Tests
 * ------------------------------------------------------------
 * Tests the actual image upload and moderation lifecycle,
 * including database persistence, filesystem storage,
 * administrator approval, rejection and uploader ownership.
 *
 * No API responses are mocked.
 * Temporary accounts and images are removed after testing.
 * ============================================================
 */

describe("Image Moderation Integration", () => {
  let regularAccount;
  let adminAccount;

  let regularToken;
  let adminToken;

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
      expect(response.body.token).to.be.a("string").and.not.be.empty;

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

  function uploadImage() {
    return cy.fixture("moderation-preview.png", null)
      .then((contents) => {
        return cy.window().then(async (win) => {
          const formData = new win.FormData();

          const file = new win.File(
            [new Uint8Array(contents)],
            "integration-test.png",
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

          const body = await response.json();

          return {
            status: response.status,
            body,
          };
        });
      })
      .then((response) => {
        expect(response.status).to.equal(200);
        expect(response.body.files).to.have.length(1);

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

      expect(record, "Database image record").to.exist;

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

  function verifyPublicGallery(filename, visible) {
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
            .to.equal(regularAccount.username);
        } else {
          expect(image).to.be.undefined;
        }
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
      { userType: "admin" },
      { log: false },
    ).then((account) => {
      adminAccount = account;

      return login(account);
    }).then((token) => {
      adminToken = token;
    });
  });

  beforeEach(() => {
    cy.visit("/");
  });

  // ============================================================
  // CLEANUP
  // ============================================================

  after(() => {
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
  // UPLOAD PERSISTENCE
  // ============================================================

  it("stores authenticated uploads as pending images owned by the uploader", () => {
    uploadImage().then((filename) => {
      getImageRecord(filename).then((record) => {
        expect(record.uid).to.equal(regularAccount.uid);
        expect(record.status).to.equal("pending");
        expect(record.filename).to.equal(filename);
      });

      verifyFileState(filename, false, true);

      verifyPublicGallery(filename, false);

      request(
        "GET",
        `/api/gallery/approved/${filename}`,
      ).its("status").should("equal", 404);
    });
  });

  // ============================================================
  // PENDING IMAGE RETRIEVAL AND PREVIEW
  // ============================================================

  it("allows administrators to retrieve and preview pending images", () => {
    uploadImage().then((filename) => {
      getImageRecord(filename).then((record) => {
        request(
          "GET",
          "/api/admin/images/pending",
          adminToken,
        ).then((response) => {
          expect(response.status).to.equal(200);

          const pendingImage = response.body.images.find(
            (image) => image.id === record.id,
          );

          expect(pendingImage).to.exist;
          expect(pendingImage.filename).to.equal(filename);

          expect(pendingImage.username)
            .to.equal(regularAccount.username);
        });

        request(
          "GET",
          `/api/admin/images/${record.id}/preview`,
          adminToken,
        ).then((response) => {
          expect(response.status).to.equal(200);

          expect(response.headers["content-type"])
            .to.include("image/png");
        });
      });
    });
  });

  // ============================================================
  // AUTHORIZATION AGAINST A REAL PENDING IMAGE
  // ============================================================

  it("prevents regular users from moderating an existing pending image", () => {
    uploadImage().then((filename) => {
      getImageRecord(filename).then((record) => {
        request(
          "GET",
          `/api/admin/images/${record.id}/preview`,
          regularToken,
        ).its("status").should("equal", 403);

        request(
          "POST",
          `/api/admin/images/${record.id}/approve`,
          regularToken,
        ).its("status").should("equal", 403);

        request(
          "POST",
          `/api/admin/images/${record.id}/reject`,
          regularToken,
        ).its("status").should("equal", 403);

        getImageRecord(filename)
          .its("status")
          .should("equal", "pending");

        verifyFileState(filename, false, true);
      });
    });
  });

  // ============================================================
  // APPROVAL AND UPLOADER OWNERSHIP
  // ============================================================

  it("approves an image and publicly credits its original uploader", () => {
    uploadImage().then((filename) => {
      getImageRecord(filename).then((record) => {
        request(
          "POST",
          `/api/admin/images/${record.id}/approve`,
          adminToken,
        ).then((response) => {
          expect(response.status).to.equal(200);

          expect(response.body.message)
            .to.equal("Image approved successfully.");
        });

        getImageRecord(filename).then((updatedRecord) => {
          expect(updatedRecord.status).to.equal("approved");
          expect(updatedRecord.uid).to.equal(regularAccount.uid);
          expect(updatedRecord.uid).not.to.equal(adminAccount.uid);
        });

        verifyFileState(filename, true, false);

        verifyPublicGallery(filename, true);

        request(
          "GET",
          `/api/gallery/approved/${filename}`,
        ).then((response) => {
          expect(response.status).to.equal(200);

          expect(response.headers["content-type"])
            .to.include("image/png");
        });

        request(
          "GET",
          "/api/admin/images/pending",
          adminToken,
        ).then((response) => {
          expect(response.status).to.equal(200);

          expect(
            response.body.images.some(
              (image) => image.id === record.id,
            ),
          ).to.equal(false);
        });
      });
    });
  });

  // ============================================================
  // REJECTION
  // ============================================================

  it("rejects an image and removes its physical file", () => {
    uploadImage().then((filename) => {
      getImageRecord(filename).then((record) => {
        request(
          "POST",
          `/api/admin/images/${record.id}/reject`,
          adminToken,
        ).then((response) => {
          expect(response.status).to.equal(200);

          expect(response.body.message)
            .to.equal("Image rejected successfully.");
        });

        getImageRecord(filename).then((updatedRecord) => {
          expect(updatedRecord.status).to.equal("rejected");
          expect(updatedRecord.uid).to.equal(regularAccount.uid);
        });

        verifyFileState(filename, false, false);

        verifyPublicGallery(filename, false);

        request(
          "GET",
          `/api/gallery/approved/${filename}`,
        ).its("status").should("equal", 404);

        request(
          "GET",
          "/api/admin/images/pending",
          adminToken,
        ).then((response) => {
          expect(response.status).to.equal(200);

          expect(
            response.body.images.some(
              (image) => image.id === record.id,
            ),
          ).to.equal(false);
        });
      });
    });
  });

  // ============================================================
  // REPEATED MODERATION
  // ============================================================

  ["approve", "reject"].forEach((action) => {
    it(`prevents further moderation after ${action}`, () => {
      uploadImage().then((filename) => {
        getImageRecord(filename).then((record) => {
          request(
            "POST",
            `/api/admin/images/${record.id}/${action}`,
            adminToken,
          ).its("status").should("equal", 200);

          ["approve", "reject"].forEach((nextAction) => {
            request(
              "POST",
              `/api/admin/images/${record.id}/${nextAction}`,
              adminToken,
            ).its("status").should("equal", 409);
          });

          request(
            "GET",
            `/api/admin/images/${record.id}/preview`,
            adminToken,
          ).its("status").should("equal", 404);

          const approved = action === "approve";

          getImageRecord(filename)
            .its("status")
            .should("equal", approved ? "approved" : "rejected");

          verifyFileState(filename, approved, false);
        });
      });
    });
  });

  // ============================================================
  // INVALID MODERATION IDS
  // ============================================================

  it("rejects invalid image IDs", () => {
    request(
      "GET",
      "/api/admin/images/abc/preview",
      adminToken,
    ).its("status").should("equal", 400);

    request(
      "POST",
      "/api/admin/images/abc/approve",
      adminToken,
    ).its("status").should("equal", 400);

    request(
      "POST",
      "/api/admin/images/abc/reject",
      adminToken,
    ).its("status").should("equal", 400);
  });
});
