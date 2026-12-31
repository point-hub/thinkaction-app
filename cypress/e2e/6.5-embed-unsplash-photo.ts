import { When, Then } from '@badeball/cypress-cucumber-preprocessor';

When('The user clicks the Create button.', () => {
  cy.get('nav').contains('button', 'Create').click();
  cy.contains('a', 'Create Goal').click();
});

When('The system displays the Create Goals form.', () => {
  cy.url().should('include', '/goals/create');
  cy.get('textarea').should('have.length', 4);
  cy.get('textarea').eq(0).should('be.visible');
  cy.get('textarea').eq(1).should('be.visible');
  cy.get('textarea').eq(2).should('be.visible');
  cy.get('textarea').eq(3).should('be.visible');
});

When('The user leaves one or more required fields empty in the Create Goals form.', () => {
  cy.get('textarea').eq(0).clear().type('learn painting');
  cy.get('textarea').eq(1).clear();
  cy.get('textarea').eq(2).clear();
  cy.get('textarea').eq(3).clear();
});

When('The user clicks the Next button to continue creating the goal.', () => {
  cy.contains('button', 'Next').click();
});

Then('The system displays the notification {string}.', (message: string) => {
  cy.contains(message).should('be.visible');
});

When('The user clicks the Create button and completes all required fields in the Create Goals form.', () => {
  cy.intercept('GET', '**/images/unsplash/search*').as('unsplashSearch');
  cy.get('nav').contains('button', 'Create').click();
  cy.contains('a', 'Create Goal').click();
  cy.url().should('include', '/goals/create');

  cy.get('textarea').eq(0).clear().type('mountain sunrise journal');
  cy.get('textarea').eq(1).clear().type('Write 5 reflective journal entries');
  cy.get('textarea').eq(2).clear().type('Build mindfulness and clarity');
  cy.get('textarea').eq(3).clear().type('Spend 15 minutes every morning');
  cy.contains('button', 'Next').click();
});

When('The system displays Unsplash photo references based on the keywords from the "Next week, I want to" field.', () => {
  cy.url().should('include', '/goals/create-thumbnail');
  cy.wait('@unsplashSearch').its('request.url').should('include', 'mountain');
  cy.get('[data-cy="unsplash-search-input"]').should('have.value', 'mountain sunrise journal');
  cy.get('[data-cy="unsplash-photo-item"]').should('have.length.greaterThan', 0);
});

When('The user selects an Unsplash photo and clicks Next.', () => {
  cy.get('[data-cy="unsplash-photo-item"]').first().click();
  cy.contains('Photo by').should('be.visible');
  cy.get('[data-cy="unsplash-next-btn"]').should('be.visible').click();
});

When('The system displays the image cropping interface, allowing the user to adjust the image before using it.', () => {
  cy.contains('button', 'Use This Image', { timeout: 15000 }).should('be.visible');
  cy.get('body').then(($body) => {
    if ($body.find('button:contains("Got it")').length) {
      cy.contains('button', 'Got it').click();
    }
  });
  cy.wait(300);
  cy.contains('button', 'Use This Image').click();
  cy.get('[data-cy="unsplash-next-btn"]').should('be.visible').click();
  cy.url().should('include', '/goals/create-visibility');
  // Verify heroicons rendered visibly in production build
  cy.get('span.i-heroicons\\:share-solid').first().should('be.visible');
});

When('The user clicks the Post button to publish the goal.', () => {
  cy.intercept('POST', '**/goals').as('createGoal');
  cy.intercept('POST', '**/images/unsplash/download').as('trackDownload');
  cy.contains('button', 'Post').click();
  cy.wait('@createGoal').then((interception) => {
    expect(interception.response?.statusCode).to.be.oneOf([200, 201]);
    expect(interception.request.body).to.have.property('thumbnail_source');
    expect(interception.request.body.thumbnail_source.source).to.eq('unsplash');
    expect(interception.request.body).to.not.have.property('thumbnail_blob');
    expect(interception.request.body).to.not.have.property('unsplash_download_location');
  });
  cy.wait('@trackDownload').its('response.statusCode').should('be.oneOf', [200, 201, 204]);
});

Then('The system successfully creates the goal and redirects the user to the Feed page.', () => {
  cy.url().should('eq', `${Cypress.config('baseUrl')}/`);
  cy.contains('mountain sunrise journal').should('be.visible');
  cy.get('[data-cy="unsplash-attribution"]').first().should('contain.text', 'Photo by');
});
