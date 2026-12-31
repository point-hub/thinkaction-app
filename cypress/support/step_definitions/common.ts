import { Before, Given, When, Then } from '@badeball/cypress-cucumber-preprocessor';

Before(() => {
  cy.resetMockApi();
  cy.logout();
});

Given('The user is not logged in to ThinkAction App.', () => {
  cy.logout();
});

When('The user opens the ThinkAction Feed page.', () => {
  cy.visit('/');
  cy.contains('tigermom', { timeout: 15000 }).should('be.visible');
});

Then('The system displays the Feed page without the "Create Goals" button.', () => {
  cy.get('nav').contains('button', 'Create').should('not.exist');
  cy.get('button[aria-label="Create"]').should('not.exist');
  cy.contains('a', 'Create Goal').should('not.exist');
});

Given('The user is logged in to ThinkAction App and is on the Feed page.', () => {
  cy.login('nrainii');
  cy.visit('/');
  cy.contains('button', 'Create').should('be.visible');
  // Wait for client-side onMounted hydration before interacting with nav panels
  cy.get('[data-cy="story-thumbnail-item"]', { timeout: 15000 }).should('have.length.greaterThan', 0);
});
