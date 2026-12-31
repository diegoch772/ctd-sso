import { describe } from '@jest/globals';
import { InMemoryApplications, InMemoryGrants, InMemoryServices } from './registry-fixture.ts';
import { describeRepositoryContract } from './repository-contract.ts';

describe('repositorios en memoria', () => {
  describeRepositoryContract(() =>
    Promise.resolve({
      applications: new InMemoryApplications(),
      services: new InMemoryServices(),
      grants: new InMemoryGrants(),
    }),
  );
});
