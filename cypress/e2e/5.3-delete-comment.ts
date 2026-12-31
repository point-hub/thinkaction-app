import { Given, When, Then } from '@badeball/cypress-cucumber-preprocessor';

const API_BASE = Cypress.expose('API_BASE') || 'http://127.0.0.1:4174/v1';

Given('user @nraini is logged in to the Thinkaction app', () => {
  cy.login('nraini');
  cy.visit('/');
  cy.contains('tigermom').should('be.visible');
});

Given('user @helmi.cest has commented on the goal of @tigermom', () => {
  cy.visit('/goals/6720b0000000000000000002');
  cy.contains('helmi.cest').should('be.visible');
});

When('user @nraini clicks the comment button on the goal @tigermom', () => {
  cy.get('.i-lucide\\:message-circle').first().click();
});

Then('the comment list is displayed', () => {
  cy.get('[data-cy="comments-modal"]').should('be.visible').within(() => {
    cy.contains('h2', 'Comments').should('be.visible');
    cy.get('[data-cy="comment-item"]').should('have.length.greaterThan', 0);
  });
});

Then('the comment of @helmi.cest is displayed without the trash button', () => {
  cy.get('[data-cy="comments-modal"]').within(() => {
    cy.get('[data-cy="comment-item"]')
      .contains('helmi.cest')
      .closest('[data-cy="comment-item"]')
      .within(() => {
        cy.get('[data-cy="delete-comment-btn"]').should('not.exist');
      });
  });
});

Then('the system does not allow user @nraini to delete the comment of @helmi.cest', () => {
  cy.request({
    method: 'DELETE',
    url: `${API_BASE}/comments/6740d0000000000000000005`,
    failOnStatusCode: false,
  }).its('status').should('eq', 403);
});

Given('The user @nrainii is logged in to ThinkAction App.', () => {
  cy.login('nrainii');
  cy.visit('/');
  cy.contains('tigermom').should('be.visible');
});

When('The user opens the comment section of @tigermom goal.', () => {
  cy.visit('/goals/6720b0000000000000000002');
  cy.get('.i-lucide\\:message-circle').first().click();
  cy.get('[data-cy="comments-modal"]').should('be.visible').contains('h2', 'Comments').should('be.visible');
});

When('The user clicks the trash can icon on their comment.', () => {
  cy.intercept('DELETE', '**/comments/*').as('deleteComment');
  cy.get('[data-cy="comments-modal"]').within(() => {
    cy.get('[data-cy="comment-item"]')
      .contains('Comment to remove by nrainii')
      .closest('[data-cy="comment-item"]')
      .find('[data-cy="delete-comment-btn"]')
      .should('be.visible')
      .click();
  });
  cy.wait('@deleteComment').its('response.statusCode').should('eq', 200);
});

Then('The system removes the selected comment from the comment list.', () => {
  cy.get('[data-cy="comments-modal"]').contains('Comment to remove by nrainii').should('not.exist');
  cy.contains('Comment deleted.').should('be.visible');
});
