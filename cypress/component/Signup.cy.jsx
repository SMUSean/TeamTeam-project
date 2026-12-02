/**
 * @file Signup.cy.jsx
 * @description This file contains Cypress component tests for the Signup component.
 * @author Lee Jonah
 */

import React from "react";
import { MemoryRouter } from "react-router-dom";
import Signup from "../../src/pages/Signup";

describe("Signup Component", () => {
  beforeEach(() => {
    cy.mount(
      //renders individual component without the need for a full page load
      <MemoryRouter>
        <Signup />
      </MemoryRouter>,
    );
  });

  it("toggles password visibility", () => {
    //manually created cypress test for stpp
    cy.get("#password").should("have.attr", "type", "password");
    cy.get("#password").parent().find("button").click();
    cy.get("#password").should("have.attr", "type", "text");
    cy.get("#password").parent().find("button").click();
    cy.get("#password").should("have.attr", "type", "password");
  });

  it("updates password complexity indicators as the user types", () => {
    // AI-generated Cypress component test for STPP

    const validClass = "text-emerald-700";

    // Initially, none of the password requirements should be satisfied
    cy.get("li").filter(`.${validClass}`).should("have.length", 0);

    // Satisfy the minimum length requirement
    cy.get("#password").type("abcdefgh");

    cy.contains("li", "At least 8 characters").should("have.class", validClass);

    cy.get("li").filter(`.${validClass}`).should("have.length", 1);

    // Satisfy the uppercase and lowercase requirement
    cy.get("#password").type("A");

    cy.contains("li", "Uppercase and lowercase letters").should(
      "have.class",
      validClass,
    );

    cy.get("li").filter(`.${validClass}`).should("have.length", 2);

    // Satisfy the number requirement
    cy.get("#password").type("1");

    cy.contains("li", "At least one number").should("have.class", validClass);

    cy.get("li").filter(`.${validClass}`).should("have.length", 3);

    // Satisfy the special character requirement
    cy.get("#password").type("!");

    cy.contains("li", "At least one special character").should(
      "have.class",
      validClass,
    );

    cy.get("li").filter(`.${validClass}`).should("have.length", 4);

    // Clearing the password should reset all requirements
    cy.get("#password").clear();

    cy.get("li").filter(`.${validClass}`).should("have.length", 0);
  });
});
