-- Artículos: el cultivo pasa de texto a enlace. Si no está en el catálogo, se conserva en las notas.
ALTER TABLE `inventory_items`
    ADD COLUMN `category` VARCHAR(20) NOT NULL DEFAULT 'insumo',
    ADD COLUMN `crop_id` CHAR(36) NULL,
    ADD COLUMN `unit_cost` DECIMAL(12, 4) NULL,
    ADD COLUMN `notes` TEXT NULL,
    ADD COLUMN `archived_at` DATETIME(3) NULL,
    ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);

UPDATE `inventory_items` SET `category` = 'cosecha' WHERE `track_lots` OR `crop_name` IS NOT NULL;
UPDATE `inventory_items` i
    JOIN `crops` c ON c.`organization_id` = i.`organization_id` AND c.`name` = i.`crop_name`
    SET i.`crop_id` = c.`id`;
UPDATE `inventory_items` SET `notes` = CONCAT('Cultivo: ', `crop_name`)
    WHERE `crop_name` IS NOT NULL AND `crop_id` IS NULL;

ALTER TABLE `inventory_items` DROP COLUMN `crop_name`;
ALTER TABLE `inventory_items` ADD CONSTRAINT `inventory_items_crop_id_fkey` FOREIGN KEY (`crop_id`) REFERENCES `crops`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `inventory_items` ADD CONSTRAINT `inventory_items_quantity_check` CHECK (`quantity` >= 0);

-- Lotes: hasta ahora eran un texto en cada movimiento.
CREATE TABLE `lots` (
    `id` CHAR(36) NOT NULL,
    `organization_id` CHAR(36) NOT NULL,
    `item_id` CHAR(36) NOT NULL,
    `code` VARCHAR(80) NOT NULL,
    `quantity` DECIMAL(14, 3) NOT NULL DEFAULT 0,
    `expires_at` DATE NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `lots_item_id_code_key`(`item_id`, `code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO `lots` (`id`, `organization_id`, `item_id`, `code`, `quantity`, `created_at`)
    SELECT UUID(), `organization_id`, `item_id`, MIN(`lot_code`), SUM(`delta`), MIN(`created_at`)
    FROM `stock_movements`
    WHERE `lot_code` IS NOT NULL
    GROUP BY `organization_id`, `item_id`, `lot_code`;

ALTER TABLE `lots` ADD CONSTRAINT `lots_organization_id_fkey` FOREIGN KEY (`organization_id`) REFERENCES `organizations`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `lots` ADD CONSTRAINT `lots_item_id_fkey` FOREIGN KEY (`item_id`) REFERENCES `inventory_items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `lots` ADD CONSTRAINT `lots_quantity_check` CHECK (`quantity` >= 0);

-- Movimientos: tipo, fecha, lote, autor y anulación.
ALTER TABLE `stock_movements`
    ADD COLUMN `lot_id` CHAR(36) NULL,
    ADD COLUMN `kind` VARCHAR(20) NULL,
    ADD COLUMN `performed_at` DATE NULL,
    ADD COLUMN `reverses_id` CHAR(36) NULL,
    ADD COLUMN `created_by_id` CHAR(36) NULL;

UPDATE `stock_movements` SET `kind` = IF(`delta` < 0, 'salida', 'entrada'), `performed_at` = DATE(`created_at`);
UPDATE `stock_movements` m
    JOIN `lots` l ON l.`item_id` = m.`item_id` AND l.`code` = m.`lot_code`
    SET m.`lot_id` = l.`id`;

ALTER TABLE `stock_movements`
    MODIFY `kind` VARCHAR(20) NOT NULL,
    MODIFY `performed_at` DATE NOT NULL;

CREATE UNIQUE INDEX `stock_movements_reverses_id_key` ON `stock_movements`(`reverses_id`);
CREATE INDEX `stock_movements_organization_id_performed_at_idx` ON `stock_movements`(`organization_id`, `performed_at`);
-- Antes de quitar el índice antiguo: la clave ajena del artículo necesita uno que empiece por él.
CREATE INDEX `stock_movements_item_id_performed_at_idx` ON `stock_movements`(`item_id`, `performed_at`);
DROP INDEX `stock_movements_item_id_lot_code_idx` ON `stock_movements`;
ALTER TABLE `stock_movements` DROP COLUMN `lot_code`;

ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_lot_id_fkey` FOREIGN KEY (`lot_id`) REFERENCES `lots`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_reverses_id_fkey` FOREIGN KEY (`reverses_id`) REFERENCES `stock_movements`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;
ALTER TABLE `stock_movements` ADD CONSTRAINT `stock_movements_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
