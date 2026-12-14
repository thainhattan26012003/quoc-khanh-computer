import * as migration_20261213_200905_initial from './20261213_200905_initial';
import * as migration_20261214_083608_stock_movements_import_ref from './20261214_083608_stock_movements_import_ref';

export const migrations = [
  {
    up: migration_20261213_200905_initial.up,
    down: migration_20261213_200905_initial.down,
    name: '20261213_200905_initial',
  },
  {
    up: migration_20261214_083608_stock_movements_import_ref.up,
    down: migration_20261214_083608_stock_movements_import_ref.down,
    name: '20261214_083608_stock_movements_import_ref'
  },
];
