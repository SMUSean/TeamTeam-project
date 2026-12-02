import React from "react";
import { MemoryRouter } from "react-router-dom";
import Login from "../../src/pages/Login";

describe("Login password visibility", () => {
  it("shows the password when the Show button is pressed", () => {
    cy.mount(
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    );

    cy.get('[data-cy="password"]')
      .should("have.attr", "type", "password")
      .type("my-secret-password");

    cy.contains("button", "Show").click();

    cy.get('[data-cy="password"]')
      .should("have.attr", "type", "text")
      .and("have.value", "my-secret-password");
  });
});
