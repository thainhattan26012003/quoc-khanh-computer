import * as migration_20261213_200905_initial from './20261213_200905_initial';
import * as migration_20261214_083608_stock_movements_import_ref from './20261214_083608_stock_movements_import_ref';
import * as migration_20261218_060000_category_theme_accent from './20261218_060000_category_theme_accent';
import * as migration_20261218_102139_sale_ends_at from './20261218_102139_sale_ends_at';
import * as migration_20261219_163329_kho_gia_von from './20261219_163329_kho_gia_von';
import * as migration_20261219_205015_stock_movements_chain_idx from './20261219_205015_stock_movements_chain_idx';
import * as migration_20261222_055124_hop_thu from './20261222_055124_hop_thu';
import * as migration_20261222_123506_inbox_private_reply from './20261222_123506_inbox_private_reply';
import * as migration_20261222_124016_web_chat_switch from './20261222_124016_web_chat_switch';

export const migrations = [
  {
    up: migration_20261213_200905_initial.up,
    down: migration_20261213_200905_initial.down,
    name: '20261213_200905_initial',
  },
  {
    up: migration_20261214_083608_stock_movements_import_ref.up,
    down: migration_20261214_083608_stock_movements_import_ref.down,
    name: '20261214_083608_stock_movements_import_ref',
  },
  {
    up: migration_20261218_060000_category_theme_accent.up,
    down: migration_20261218_060000_category_theme_accent.down,
    name: '20261218_060000_category_theme_accent',
  },
  {
    up: migration_20261218_102139_sale_ends_at.up,
    down: migration_20261218_102139_sale_ends_at.down,
    name: '20261218_102139_sale_ends_at',
  },
  {
    up: migration_20261219_163329_kho_gia_von.up,
    down: migration_20261219_163329_kho_gia_von.down,
    name: '20261219_163329_kho_gia_von',
  },
  {
    up: migration_20261219_205015_stock_movements_chain_idx.up,
    down: migration_20261219_205015_stock_movements_chain_idx.down,
    name: '20261219_205015_stock_movements_chain_idx',
  },
  {
    up: migration_20261222_055124_hop_thu.up,
    down: migration_20261222_055124_hop_thu.down,
    name: '20261222_055124_hop_thu',
  },
  {
    up: migration_20261222_123506_inbox_private_reply.up,
    down: migration_20261222_123506_inbox_private_reply.down,
    name: '20261222_123506_inbox_private_reply',
  },
  {
    up: migration_20261222_124016_web_chat_switch.up,
    down: migration_20261222_124016_web_chat_switch.down,
    name: '20261222_124016_web_chat_switch'
  },
];
