import * as migration_20261213_200905_initial from './20261213_200905_initial';

export const migrations = [
  {
    up: migration_20261213_200905_initial.up,
    down: migration_20261213_200905_initial.down,
    name: '20261213_200905_initial'
  },
];
