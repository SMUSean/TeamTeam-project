import React from "react";
import { MemoryRouter } from "react-router-dom";
import { Navbar } from "../../src/Components/navbar";
import "../../src/index.css";

describe("Navbar", () => {
  it("only highlights the current page in the mobile menu", () => {
    cy.viewport(390, 844);
    cy.intercept("GET", "https://api.openweathermap.org/**", {
      statusCode: 200,
      body: { main: { temp: 12 }, weather: [{ icon: "01d" }], name: "Test" },
    });
    cy.mount(
      <MemoryRouter initialEntries={["/gallery"]}>
        <Navbar />
      </MemoryRouter>,
    );

    cy.get("header nav").should("not.have.class", "responsive_nav");
    cy.get("header nav .nav-active-indicator").should("not.be.visible");
    cy.get('header nav [aria-current="page"]')
      .should("have.length", 1)
      .and("contain.text", "Gallery");

    cy.get("header > button.nav-btn").click();

    cy.get("header nav").should("have.class", "responsive_nav");
    cy.get("header nav .nav-active-indicator").should("not.be.visible");
    cy.get('header nav [aria-current="page"]')
      .should("have.length", 1)
      .and("contain.text", "Gallery");
  });
});
